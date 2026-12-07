import { createClient } from '@supabase/supabase-js';

export const authOptions = { auth: { persistSession: false, autoRefreshToken: false } };

export function serverDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  return url && key ? createClient(url, key, authOptions) : null;
}
