import { supabase } from '../supabase';

// Shapes and calls for game links (supabase/migrations/20261228230000_game_links.sql).
export type Guest = { id: string; check_in_id: string; name: string; arrives_at: string };
export type Game = { spots: number; taken: number; closed: boolean; guests: Guest[] };
export type Games = Record<string, Game>;

// Loaded apart from the check-in feed, so Home keeps working on a database that doesn't
// have this migration yet. null means "not available here": the UI then shows nothing.
export async function loadGames(): Promise<Games | null> {
  const [links, guests] = await Promise.all([
    supabase.from('game_links').select('check_in_id, spots, taken, closed_at'),
    supabase.from('game_guests').select('id, check_in_id, name, arrives_at').order('arrives_at'),
  ]);
  if (links.error || guests.error) return null;
  return Object.fromEntries(links.data.map(l => [l.check_in_id, {
    spots: l.spots, taken: l.taken, closed: !!l.closed_at,
    guests: (guests.data as Guest[]).filter(g => g.check_in_id === l.check_in_id),
  }]));
}

export const spotsLeft = (g: Game) => Math.max(0, g.spots - g.taken);
export const isOpen = (g: Game) => !g.closed && spotsLeft(g) > 0;
export const spotsText = (n: number) => `${n} ${n === 1 ? 'spot' : 'spots'} open`;
export const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const gameLink = (code: string) => `${window.location.origin}/g/${code}`;
export const isGameCode = (s: string) => /^[\w-]{16,64}$/.test(s);
export const needText = (host: string, left: number) => `${host} needs ${left === 1 ? 'one more' : `${left} more`} right now`;
// Says nothing about the place: everyone in the chat can read it.
export const inviteText = (left: number, code: string) =>
  `We need ${left === 1 ? 'one more' : `${left} more`} right now. First to tap is in: ${gameLink(code)}`;
