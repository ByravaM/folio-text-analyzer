import { createClient } from '@supabase/supabase-js';
import { limitAnalysis, validate } from '../../../lib/text.js';

const fail = (error, status) => Response.json({ error }, { status });
const options = { auth: { persistSession: false, autoRefreshToken: false } };

async function authenticate(request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return { error: fail('Sign in to continue.', 401) };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { error: fail('Account service is not configured.', 503) };
  const db = createClient(url, key, { ...options, global: { headers: { Authorization: 'Bearer ' + token } } });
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
  const { user, error } = await authenticate(request);
  if (error) return error;
  let body;
  try { body = await request.json(); } catch { return fail('Enter a valid JSON body.', 400); }
  const issue = validate(body?.passages);
  if (issue) return fail(issue, 400);
  const passages = body.passages.map(text => text.trim());
  const model = process.env.GEMINI_MODEL;
  const key = process.env.GEMINI_API_KEY;
  if (!model || !key || !process.env.SUPABASE_SECRET_KEY) return fail('Analysis service is not configured.', 503);
  let analysis;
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
    analysis = limitAnalysis((data.candidates?.[0]?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? '').join(' '));
    if (!analysis) return fail('The AI returned no analysis. Review the passages and retry.', 502);
  } catch { return fail('The AI request could not finish. Please retry.', 502); }
  const writer = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, options);
  const saved = await writer.rpc('save_analysis', { owner_id: user.id, analysis_text: analysis, bodies: passages });
  if (saved.error) return fail('Could not save your analysis. Please retry.', 503);
  return Response.json({ id: saved.data, analysis }, { status: 201 });
}
