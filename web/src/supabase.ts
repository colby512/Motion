import { createClient } from '@supabase/supabase-js';

// Public values (they ship in the bundle anyway). Env vars override them, e.g. for a staging project.
const url = (import.meta.env.VITE_SUPABASE_URL as string) || 'https://bwnorshaofnvijeqqqcb.supabase.co';
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) || 'sb_publishable_0s3ONDbwIf4gqZYlJq9DVg_qgCj8ECM';

// Publishable key only. All visibility is enforced by Postgres RLS, not by this client.
export const supabase = createClient(url, key);

export type Spot = { id: string; name: string };
export type Member = { user_id: string; role?: 'member' | 'co_leader'; added_at?: string; profile: { display_name: string } | null };
export type Circle = { id: string; name: string; members: Member[] };
export type CheckIn = {
  id: string;
  host_id: string;
  message: string;
  invite_note: string | null;
  starts_at: string;
  ends_at: string;
  ended_at: string | null;
  spot: { id: string; name: string } | null;
  host: { display_name: string } | null;
  audiences: { circle: { id: string; name: string } | null }[];
  responses: { user_id: string; who: { display_name: string } | null }[];
};

export const CHECK_IN_SELECT =
  'id, host_id, message, invite_note, starts_at, ends_at, ended_at,' +
  ' spot:spots(id, name), host:profiles!check_ins_host_id_fkey(display_name),' +
  ' audiences:check_in_audiences(circle:circles(id, name)),' +
  ' responses:check_in_responses(user_id, who:profiles(display_name))';

export const DEMO_PASSWORD = 'motion-demo-2026'; // synthetic demo accounts only
export const DEMO_USERS = [
  { email: 'host@motion.demo', name: 'Hana', role: 'Host · owns Sports and Game Night gangs' },
  { email: 'sports@motion.demo', name: 'Sam', role: 'In Hana’s Sports gang' },
  { email: 'games@motion.demo', name: 'Gia', role: 'In Hana’s Game Night gang' },
  { email: 'outsider@motion.demo', name: 'Oz', role: 'Not in any of Hana’s gangs' },
];

export function initials(s: string) {
  return s.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '·';
}
export function firstName(s?: string | null) {
  return (s || 'A friend').replace(/\s*\(.*\)$/, '');
}
export function fmtLeft(ms: number) {
  if (ms <= 0) return '0:00';
  const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
