import { createHmac, randomUUID } from 'node:crypto';

const cookie = 'folio_guest';
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export function guestId(request) {
  const value = request.cookies.get(cookie)?.value;
  return uuid.test(value ?? '') ? value : null;
}

export function createGuest(response) {
  response.cookies.set(cookie, randomUUID(), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    maxAge: 365 * 24 * 60 * 60, path: '/'
  });
}

export function guestNetwork(request) {
  const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim();
  return process.env.VERCEL && ip
    ? createHmac('sha256', process.env.SUPABASE_SECRET_KEY).update('folio-guest:' + ip).digest('hex')
    : null;
}
