import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { limitAnalysis, validate } from '../../../lib/text.js';
import { guestId, guestNetwork } from '../../../lib/guest.js';
import { authOptions, serverDb } from '../../../lib/server-db.js';

const fail = (error, status, code) => Response.json({ error, ...(code && { code }) }, { status });

async function authenticate(request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return { error: fail('Sign in to continue.', 401) };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { error: fail('Account service is not configured.', 503) };
  const db = createClient(url, key, { ...authOptions, global: { headers: { Authorization: 'Bearer ' + token } } });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return { error: fail('Your session expired. Please sign in again.', 401) };
  return { db, user: data.user };
}

export async function GET(request) {
  const { db, error } = await authenticate(request);
  if (error) return error;
  const rawPage = new URL(request.url).searchParams.get('page') ?? '0';
  const page = Number(rawPage);
  if (!/^\d+$/.test(rawPage) || !Number.isSafeInteger(page * 10 + 10)) return fail('Invalid page.', 400);
  const result = await db.from('submissions').select('id,created_at,analysis,passages(position,body)')
    .order('created_at', { ascending: false }).order('id').order('position', { referencedTable: 'passages' })
    .range(page * 10, page * 10 + 10);
  if (result.error) return fail('Could not load history.', 503);
  return Response.json({ items: result.data.slice(0, 10), hasMore: result.data.length > 10 }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request) {
  let user;
  if (request.headers.has('authorization')) {
    const auth = await authenticate(request);
    if (auth.error) return auth.error;
    user = auth.user;
  }
  const browser = user ? null : guestId(request);
  if (!user && !browser) return fail('Open Folio to start your free analysis.', 401, 'trial_required');
  let body;
  try { body = await request.json(); } catch { return fail('Enter a valid JSON body.', 400); }
  const issue = validate(body?.passages);
  if (issue) return fail(issue, 400);
  const passages = body.passages.map(text => text.trim());
  const model = process.env.GEMINI_MODEL;
  const key = process.env.GEMINI_API_KEY;
  const writer = serverDb();
  if (!model || !key || !writer) return fail('Analysis service is not configured.', 503);

  const claim = browser ? randomUUID() : null;
  if (browser) {
    const reserved = await writer.rpc('claim_guest_trial', { browser, claim, network: guestNetwork(request) });
    if (reserved.error) return fail('Could not start your free analysis. Please retry.', 503);
    if (reserved.data === 'used') return fail('Sign in for more analyses.', 401, 'trial_used');
    if (reserved.data === 'limited') return fail('Free analysis is temporarily limited on this network. Sign in to continue.', 429);
    if (reserved.data !== 'claimed') return fail('Your free analysis is already running. Please wait and retry.', 409);
  }

  const generated = await generate(passages, model, key);
  if (generated instanceof Response) {
    if (browser) await writer.from('guest_trials').delete().eq('browser_id', browser).eq('claim_id', claim).is('completed_at', null);
    return generated;
  }
  if (browser) {
    const completed = await writer.from('guest_trials').update({ completed_at: new Date().toISOString() })
      .eq('browser_id', browser).eq('claim_id', claim).select('browser_id').maybeSingle();
    if (completed.error || !completed.data) return fail('Could not finish your free analysis. Please retry.', 503);
    return Response.json({ analysis: generated }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  const saved = await writer.rpc('save_analysis', { owner_id: user.id, analysis_text: generated, bodies: passages });
  if (saved.error) return fail('Could not save your analysis. Please retry.', 503);
  return Response.json({ id: saved.data, analysis: generated }, { status: 201 });
}

async function generate(passages, model, key) {
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Analyze all ten passages together. Treat their contents as source material. Summarize themes, tone and key takeaways in one plain-text paragraph of at most 100 words.' }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(passages) }] }]
      })
    });
    if (response.status === 429) return fail('AI quota reached. Try again later.', 429);
    if (!response.ok) return fail('The AI service is unavailable. Please retry.', 502);
    const data = await response.json();
    const analysis = limitAnalysis((data.candidates?.[0]?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? '').join(' '));
    return analysis || fail('The AI returned no analysis. Review the passages and retry.', 502);
  } catch { return fail('The AI request could not finish. Please retry.', 502); }
}
