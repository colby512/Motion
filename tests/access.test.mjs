// Motion access tests: real sign-ins + direct PostgREST reads/writes with the publishable key only.
// Run: node tests/access.test.mjs   (reads web/.env.local or env vars)
import { createClient } from '../web/node_modules/@supabase/supabase-js/dist/index.mjs';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  (() => { try { return readFileSync(new URL('../web/.env.local', import.meta.url), 'utf8'); } catch { return ''; } })()
    .split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])
);
const URL_ = process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
const PW = 'motion-demo-2026';
const SPOT_PICKLE = 'bbbbbbbb-0000-4000-8000-000000000001';
const SPOT_MAHJONG = 'bbbbbbbb-0000-4000-8000-000000000002';
const SPOT_OZ = 'bbbbbbbb-0000-4000-8000-000000000009';
const C_SPORTS = 'aaaaaaaa-0000-4000-8000-000000000001';
const C_GAMES = 'aaaaaaaa-0000-4000-8000-000000000002';
const C_OZ = 'aaaaaaaa-0000-4000-8000-000000000009';
const SPORTS_ID = '22222222-2222-4222-8222-222222222222';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${extra}`); }
};
const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function login(email) {
  const c = client();
  const { error } = await c.auth.signInWithPassword({ email, password: PW });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return c;
}
const ids = (rows) => (rows || []).map(r => r.id);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const host = await login('host@motion.demo');
const sports = await login('sports@motion.demo');
const games = await login('games@motion.demo');
const outsider = await login('outsider@motion.demo');
const anon = client();

// Own spot per run, so other live demo check-ins on the shared database can't affect results.
const { data: tmpSpot, error: tse } = await host.from('spots').insert({ name: 'Test courts ' + Date.now() % 100000 }).select('id').single();
if (tse) throw new Error('could not create test spot: ' + tse.message);
const SPOT_T = tmpSpot.id;

console.log('\n1. Host shares two check-ins through the real DB');
const { data: ciSports, error: e1 } = await host.rpc('share_check_in', {
  p_spot_id: SPOT_T, p_circle_ids: [C_SPORTS], p_message: 'Need a fourth', p_invite_note: 'Bring a paddle if you have one', p_minutes: 45 });
ok(!e1 && ciSports, 'host shares Pickleball → Sports', e1?.message);
const { data: ciGames, error: e2 } = await host.rpc('share_check_in', {
  p_spot_id: SPOT_MAHJONG, p_circle_ids: [C_GAMES], p_message: 'One seat open', p_invite_note: 'Beginners welcome', p_minutes: 90 });
ok(!e2 && ciGames, 'host shares Mahjong → Game Night', e2?.message);

console.log('\n2. Direct reads: who sees what');
const read = async (c) => (await c.from('check_ins').select('id, spot_id, message').in('id', [ciSports, ciGames])).data || [];
let r = await read(host);   ok(r.length === 2, 'host reads both own check-ins', JSON.stringify(r));
r = await read(sports);     ok(r.length === 1 && r[0].id === ciSports, 'Sports friend reads only Pickleball', JSON.stringify(r));
r = await read(games);      ok(r.length === 1 && r[0].id === ciGames, 'Game Night friend reads only Mahjong', JSON.stringify(r));
r = await read(outsider);   ok(r.length === 0, 'outsider reads nothing', JSON.stringify(r));
r = await read(anon);       ok(r.length === 0, 'signed-out (anon) reads nothing', JSON.stringify(r));
r = (await outsider.from('check_ins').select('id')).data || [];
ok(r.length === 0, 'outsider unfiltered select on check_ins returns 0 rows');
r = (await sports.from('spots').select('id,name')).data || [];
ok(ids(r).includes(SPOT_T) && !ids(r).includes(SPOT_MAHJONG) && !ids(r).includes(SPOT_OZ), 'Sports friend sees the shared spot name, not others', JSON.stringify(r));
r = (await outsider.from('spots').select('id')).data || [];
ok(r.length === 1 && r[0].id === SPOT_OZ, 'outsider sees only their own spot');
r = (await sports.from('check_in_audiences').select('*')).data || [];
ok(r.length === 0, 'friend cannot read audience lists');
r = (await sports.from('circle_members').select('*')).data || [];
ok(r.every(m => m.user_id === SPORTS_ID), 'friend sees only their own membership rows');

console.log('\n3. Write rules');
let { error } = await outsider.rpc('share_check_in', { p_spot_id: SPOT_PICKLE, p_circle_ids: [C_OZ], p_message: 'x', p_minutes: 45 });
ok(!!error, "outsider cannot check in at host's spot");
({ error } = await host.rpc('share_check_in', { p_spot_id: SPOT_PICKLE, p_circle_ids: [C_OZ], p_message: 'x', p_minutes: 45 }));
ok(!!error, "host cannot share to someone else's circle");
({ error } = await host.rpc('share_check_in', { p_spot_id: SPOT_PICKLE, p_circle_ids: [], p_message: 'x', p_minutes: 45 }));
ok(!!error, 'share with zero circles is rejected (no implicit audience)');
({ error } = await host.from('check_in_audiences').insert({ check_in_id: ciSports, circle_id: C_OZ }));
ok(!!error, "host cannot attach another user's circle directly");
({ error } = await outsider.from('check_in_audiences').insert({ check_in_id: ciSports, circle_id: C_OZ }));
ok(!!error, "outsider cannot add audience to host's check-in");
let upd = await sports.from('check_ins').update({ message: 'hijacked' }).eq('id', ciSports).select();
ok((upd.data || []).length === 0, "friend cannot edit host's check-in");
upd = await sports.from('check_ins').update({ ended_at: new Date().toISOString() }).eq('id', ciSports).select();
ok((upd.data || []).length === 0, "friend cannot stop host's check-in");
({ error } = await host.from('check_ins').update({ host_id: SPORTS_ID }).eq('id', ciSports));
ok(!!error, 'host cannot reassign host_id');
({ error } = await sports.from('circle_members').insert({ circle_id: C_GAMES, user_id: SPORTS_ID }));
ok(!!error, 'friend cannot add themselves to another circle');

console.log("\n4. I'm coming");
({ error } = await sports.from('check_in_responses').insert({ check_in_id: ciSports }));
ok(!error, "Sports friend taps I'm coming", error?.message);
({ error } = await outsider.from('check_in_responses').insert({ check_in_id: ciSports }));
ok(!!error, "outsider cannot respond");
({ error } = await games.from('check_in_responses').insert({ check_in_id: ciSports }));
ok(!!error, "Game Night friend cannot respond to Sports check-in");
r = (await host.from('check_in_responses').select('user_id').eq('check_in_id', ciSports)).data || [];
ok(r.length === 1 && r[0].user_id === SPORTS_ID, 'host sees who is coming');
r = (await outsider.from('check_in_responses').select('*')).data || [];
ok(r.length === 0, 'outsider sees no responses');

console.log('\n5. Revoke membership removes access on next refresh');
({ error } = await host.from('circle_members').delete().eq('circle_id', C_SPORTS).eq('user_id', SPORTS_ID));
ok(!error, 'host removes Sam from Sports', error?.message);
r = await read(sports);   ok(r.length === 0, 'removed friend can no longer read check-in');
r = (await sports.from('spots').select('id')).data || []; ok(!ids(r).includes(SPOT_T), 'removed friend can no longer read spot');
r = (await sports.from('check_in_responses').select('*')).data || []; ok(r.length === 0, 'removed friend can no longer read responses');
({ error } = await host.from('circle_members').insert({ circle_id: C_SPORTS, user_id: SPORTS_ID }));
ok(!error, 'host re-adds Sam');
r = await read(sports);   ok(r.length === 1, 're-added friend regains access to the still-active check-in');

console.log('\n6. Stop sharing');
upd = await host.from('check_ins').update({ ended_at: new Date().toISOString() }).eq('id', ciSports).select();
ok((upd.data || []).length === 1, 'host stops sharing Pickleball', upd.error?.message);
r = await read(sports);   ok(r.length === 0, 'friend loses access after stop');
r = (await sports.from('spots').select('id')).data || []; ok(!ids(r).includes(SPOT_T), 'spot name hidden after stop');
r = await read(host);     ok(r.length === 2, 'host still sees own ended check-in');

console.log('\n7. Expiry (no ended_at, time runs out)');
const { data: ciShort } = await host.rpc('share_check_in', { p_spot_id: SPOT_T, p_circle_ids: [C_SPORTS], p_message: 'Quick rally', p_minutes: 5 });
r = (await sports.from('check_ins').select('id').eq('id', ciShort)).data || [];
ok(r.length === 1, 'friend sees short check-in while active');
const { data: row } = await host.from('check_ins').select('starts_at').eq('id', ciShort).single();
await sleep(1500);
upd = await host.from('check_ins').update({ ends_at: new Date(new Date(row.starts_at).getTime() + 1000).toISOString() }).eq('id', ciShort).select();
ok(!upd.error, 'host sets ends_at into the past (simulated expiry)', upd.error?.message);
r = (await sports.from('check_ins').select('id').eq('id', ciShort)).data || [];
ok(r.length === 0, 'friend loses access once expired');

// Clean up: end remaining test check-ins.
await host.from('check_ins').update({ ended_at: new Date().toISOString() }).in('id', [ciGames, ciShort]).is('ended_at', null);

// ---------- Gang roles: co-leaders, hand-off, leader leaves ----------
const GAMES_ID = '33333333-3333-4333-8333-333333333333';
const HOST_ID = '11111111-1111-4111-8111-111111111111';
await host.from('circles').delete().like('name', 'Test roles%');
const { data: gang } = await host.from('circles').insert({ name: 'Test roles ' + Date.now() % 100000 }).select('id').single();
const G = gang.id;
await host.from('circle_members').insert([{ circle_id: G, user_id: SPORTS_ID }]);
await sleep(50);
await host.from('circle_members').insert([{ circle_id: G, user_id: GAMES_ID }]);

let e = (await sports.rpc('set_gang_role', { p_circle_id: G, p_user_id: SPORTS_ID, p_role: 'co_leader' })).error;
ok(!!e, 'member cannot make themselves co-leader');
e = (await host.rpc('set_gang_role', { p_circle_id: G, p_user_id: GAMES_ID, p_role: 'co_leader' })).error;
ok(!e, 'leader makes a member co-leader', e?.message);
r = (await games.from('circle_members').select('user_id, role').eq('circle_id', G)).data || [];
ok(r.length === 2, 'co-leader sees every member of the gang', JSON.stringify(r));
r = (await sports.from('circle_members').select('user_id').eq('circle_id', G)).data || [];
ok(r.length === 1 && r[0].user_id === SPORTS_ID, 'plain member sees only their own membership');
e = (await games.rpc('set_gang_role', { p_circle_id: G, p_user_id: SPORTS_ID, p_role: 'co_leader' })).error;
ok(!!e, 'co-leader cannot change roles');
upd = await sports.from('circle_members').update({ role: 'co_leader' }).eq('circle_id', G).eq('user_id', SPORTS_ID).select();
ok(!!upd.error || (upd.data || []).length === 0, 'member cannot edit their role directly');
let inv = await games.from('circle_invites').insert({ circle_id: G }).select('id').single();
ok(!inv.error, 'co-leader creates an invite link', inv.error?.message);
const INV = inv.data?.id;
inv = await sports.from('circle_invites').insert({ circle_id: G }).select('id');
ok(!!inv.error, 'plain member cannot create an invite link');
e = (await outsider.rpc('transfer_gang', { p_circle_id: G, p_user_id: '44444444-4444-4444-8444-444444444444' })).error;
ok(!!e, 'outsider cannot take over a gang');
e = (await games.rpc('transfer_gang', { p_circle_id: G, p_user_id: GAMES_ID })).error;
ok(!!e, 'co-leader cannot take the leader role');
e = (await anon.rpc('leave_gang', { p_circle_id: G })).error;
ok(!!e, 'anon cannot call leave_gang');
e = (await host.rpc('transfer_gang', { p_circle_id: G, p_user_id: '44444444-4444-4444-8444-444444444444' })).error;
ok(!!e, 'leader cannot hand off to someone outside the gang');

const { data: leftTo, error: leaveErr } = await host.rpc('leave_gang', { p_circle_id: G });
ok(!leaveErr && leftTo === GAMES_ID, 'leader leaves: role passes to the co-leader before longer-standing members', leaveErr?.message || leftTo);
r = (await games.from('circles').select('id, owner_id').eq('id', G)).data || [];
ok(r.length === 1 && r[0].owner_id === GAMES_ID, 'gang survives with the new leader');
r = (await host.from('circles').select('id').eq('id', G)).data || [];
ok(r.length === 0, 'former leader no longer sees the gang after leaving');
r = (await games.from('circle_invites').select('id').eq('id', INV)).data || [];
ok(r.length === 1, 'invite links survive the leader leaving');
r = (await games.from('circle_members').select('user_id').eq('circle_id', G)).data || [];
ok(r.length === 1 && r[0].user_id === SPORTS_ID, 'new leader is not listed twice and the member stays');

e = (await games.rpc('transfer_gang', { p_circle_id: G, p_user_id: SPORTS_ID })).error;
ok(!e, 'new leader hands off to a member', e?.message);
r = (await sports.from('circle_members').select('user_id, role').eq('circle_id', G)).data || [];
ok(r.length === 1 && r[0].user_id === GAMES_ID && r[0].role === 'co_leader', 'previous leader stays on as co-leader', JSON.stringify(r));
upd = await games.from('circle_members').delete().eq('circle_id', G).eq('user_id', GAMES_ID).select();
ok(!upd.error, 'co-leader can still leave on their own');
e = (await sports.rpc('leave_gang', { p_circle_id: G })).error;
ok(!!e, 'last person cannot leave and orphan the gang');
const del = await sports.from('circles').delete().eq('id', G).select('id');
ok((del.data || []).length === 1, 'sole leader can delete the gang', del.error?.message);
void HOST_ID;

await host.from('spots').delete().eq('id', SPOT_T);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
