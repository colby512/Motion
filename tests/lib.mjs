// Shared helpers for API-level tests (publishable key only, real sign-ins).
import { createClient } from '../web/node_modules/@supabase/supabase-js/dist/index.mjs';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  (() => { try { return readFileSync(new URL('../web/.env.local', import.meta.url), 'utf8'); } catch { return ''; } })()
    .split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])
);
export const URL_ = process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || 'https://bwnorshaofnvijeqqqcb.supabase.co';
export const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_0s3ONDbwIf4gqZYlJq9DVg_qgCj8ECM';
export const IDS = {
  host: '11111111-1111-4111-8111-111111111111', sports: '22222222-2222-4222-8222-222222222222',
  games: '33333333-3333-4333-8333-333333333333', outsider: '44444444-4444-4444-8444-444444444444',
  spotPickle: 'bbbbbbbb-0000-4000-8000-000000000001', spotOz: 'bbbbbbbb-0000-4000-8000-000000000009',
  cSports: 'aaaaaaaa-0000-4000-8000-000000000001', cGames: 'aaaaaaaa-0000-4000-8000-000000000002', cOz: 'aaaaaaaa-0000-4000-8000-000000000009',
};
export const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
export async function login(email) {
  const c = client();
  const { error } = await c.auth.signInWithPassword({ email, password: 'motion-demo-2026' });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return c;
}
let pass = 0, fail = 0;
export const ok = (cond, name, extra = '') => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name} ${extra}`); }
};
export const done = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
