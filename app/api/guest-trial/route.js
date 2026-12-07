import { NextResponse } from 'next/server';
import { createGuest, guestId } from '../../../lib/guest.js';
import { serverDb } from '../../../lib/server-db.js';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request) {
  const browser = guestId(request);
  const db = serverDb();
  if (!db) return NextResponse.json({ error: 'Guest analysis is unavailable.' }, { status: 503, headers });
  if (!browser) {
    const response = NextResponse.json({ available: true }, { headers });
    createGuest(response);
    return response;
  }
  const result = await db.from('guest_trials').select('completed_at').eq('browser_id', browser).maybeSingle();
  if (result.error) return NextResponse.json({ error: 'Guest analysis is unavailable.' }, { status: 503, headers });
  return NextResponse.json({ available: !result.data?.completed_at }, { headers });
}
