// Motion access tests: real sign-ins + direct PostgREST reads/writes with the publishable key only.
// Run: node tests/access.test.mjs   (reads web/.env.local or env vars)
import { createClient } from '../web/node_modules/@supabase/supabase-js/dist/index.mjs';
import { randomUUID } from 'node:crypto';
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
const GAMES_ID = '33333333-3333-4333-8333-333333333333';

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

console.log('\n8. Planned hangs: roles, circle membership and RSVP privacy');
const hangFields = {
  title: 'Demo paddle hang', place_name: 'Demo courts',
  starts_at: new Date(Date.now() + 86400000).toISOString(), audience: 'friends',
};
const { data: hang, error: hangError } = await host.from('events')
  .insert({ ...hangFields, circle_id: C_SPORTS }).select('id').single();
ok(!hangError && !!hang, 'host creates a private hang for their own circle', hangError?.message);
if (hang) {
  const readHang = c => c.from('events')
    .select('id, host_id, title, place_name, starts_at, rsvps_visible, guest_rsvp_limit, event_rsvps(id, user_id, display_name, status)')
    .eq('id', hang.id).maybeSingle();
  const link = (c, enable) => c.rpc('event_rsvp_link', {
    p_event_id: hang.id, ...(enable === undefined ? {} : { p_enable: enable }),
  });
  const publicEvent = token => anon.rpc('get_public_event', { p_token: token });
  const setRsvpVisibility = (c, visible) => c.from('events')
    .update({ rsvps_visible: visible }).eq('id', hang.id).select('rsvps_visible');
  const setGuestLimit = (c, limit) => c.from('events')
    .update({ guest_rsvp_limit: limit }).eq('id', hang.id).select('guest_rsvp_limit');
  const guestToken = randomUUID();
  const guestRsvp = (token, status, responseToken = guestToken) => anon.rpc('submit_public_event_rsvp', {
    p_token: token, p_guest_token: responseToken, p_guest_name: 'Demo guest', p_status: status,
  });
  try {
    let result = await readHang(sports);
    ok(!result.error && !!result.data, 'Sports member sees the event');
    ok(result.data?.guest_rsvp_limit === 50, 'hang defaults to 50 guest RSVPs');
    for (const [c, label] of [[games, 'other circle member'], [outsider, 'outsider']]) {
      result = await readHang(c);
      ok(!result.error && !result.data, `${label} does not see the event`);
    }
    result = await readHang(anon);
    ok(!!result.error, 'anon cannot read events directly');
    result = await host.from('events').insert({ ...hangFields, circle_id: C_OZ });
    ok(!!result.error, 'a non-member cannot create a hang in another circle');
    const { data: memberHang, error: memberHangError } = await sports.from('events')
      .insert({ ...hangFields, circle_id: C_SPORTS }).select('id, host_id').single();
    ok(!memberHangError && memberHang?.host_id === SPORTS_ID,
      'a circle member can create a hang and becomes its host', memberHangError?.message);
    if (memberHang) {
      try {
        result = await host.from('events').select('id').eq('id', memberHang.id).maybeSingle();
        ok(!result.error && !!result.data, 'circle owner can see a member-hosted hang');
        result = await host.from('events').update({ rsvps_visible: true }).eq('id', memberHang.id).select('id');
        ok(!result.error && result.data?.length === 0, 'circle owner cannot change visibility on a member-hosted hang');
        result = await sports.from('events').update({ rsvps_visible: true }).eq('id', memberHang.id)
          .select('rsvps_visible').single();
        ok(!result.error && result.data?.rsvps_visible === true, 'member host can enable RSVP visibility');
      } finally {
        const { error } = await sports.from('events').delete().eq('id', memberHang.id);
        ok(!error, 'member host cleans up their hang', error?.message);
      }
    }
    result = await host.from('events').insert(hangFields);
    ok(!!result.error, 'a hang cannot be created without choosing a circle');
    result = await sports.from('events').update({ title: 'Hijacked' }).eq('id', hang.id).select('id');
    ok(!result.error && result.data?.length === 0, 'circle member cannot edit event');
    result = await setRsvpVisibility(sports, true);
    ok(!result.error && result.data?.length === 0, 'circle member cannot change RSVP visibility on another host’s hang');
    result = await setGuestLimit(sports, 1);
    ok(!result.error && result.data?.length === 0, 'circle member cannot change the guest RSVP limit');
    result = await sports.from('events').select('rsvp_token').eq('id', hang.id);
    ok(!!result.error, 'circle member cannot select RSVP tokens');

    const rsvp = { event_id: hang.id, status: 'going' };
    result = await sports.from('event_rsvps').insert({ ...rsvp, user_id: SPORTS_ID });
    ok(!!result.error, 'members cannot set RSVP identity directly');
    result = await outsider.from('event_rsvps').insert(rsvp);
    ok(!!result.error, 'outsider cannot RSVP directly');
    result = await anon.from('event_rsvps').insert(rsvp);
    ok(!!result.error, 'anon cannot RSVP directly');
    result = await sports.from('event_rsvps').insert(rsvp).select('id, user_id').single();
    ok(!result.error && result.data?.user_id === SPORTS_ID, 'Sports member RSVPs as themselves', result.error?.message);
    const memberRsvpId = result.data?.id;
    if (memberRsvpId) {
      result = await sports.from('event_rsvps').update({ status: 'not_going' })
        .eq('id', memberRsvpId).select('status').single();
      ok(!result.error && result.data?.status === 'not_going', 'Sports member can change their RSVP');
      result = await host.from('event_rsvps').update({ status: 'going' }).eq('id', memberRsvpId).select('id');
      ok(!result.error && result.data?.length === 0, "host cannot change a member's RSVP");
    }
    result = await outsider.from('event_rsvps').select('id').eq('event_id', hang.id);
    ok(!result.error && result.data?.length === 0, 'outsider cannot read RSVP rows');
    result = await anon.from('event_rsvps').select('id').eq('event_id', hang.id);
    ok(!!result.error, 'anon cannot read RSVP rows');

    console.log('\n9. Public event link: opt-in, minimal payload and revocation');
    result = await link(host);
    ok(!result.error && result.data === null, 'public link is disabled by default');
    result = await link(sports, true);
    ok(!result.error && result.data === null, 'circle member cannot enable the public link');
    result = await link(anon, true);
    ok(!!result.error, 'anon cannot execute link management RPC');
    const { data: token, error: tokenError } = await link(host, true);
    ok(!tokenError && !!token && token !== hang.id, 'host explicitly enables a separate random link', tokenError?.message);
    if (token) {
      result = await link(sports);
      ok(!result.error && result.data === null, 'circle member cannot retrieve the enabled token');
      result = await publicEvent(hang.id);
      ok(!result.error && result.data?.length === 0, 'event ID does not work as an RSVP token');
      const unknown = randomUUID();
      result = await publicEvent(unknown);
      ok(!result.error && result.data?.length === 0, 'unknown token returns no event');
      result = await guestRsvp(unknown, 'going');
      ok(!result.error && result.data === 'unavailable', 'unknown token cannot create an RSVP');
      result = await publicEvent(token);
      const publicRow = result.data?.[0];
      ok(!result.error && result.data?.length === 1 &&
        Object.keys(publicRow).sort().join(',') === 'place_name,starts_at,title' &&
        publicRow.title === hangFields.title && publicRow.place_name === hangFields.place_name &&
        Date.parse(publicRow.starts_at) === Date.parse(hangFields.starts_at),
      'public RPC returns only the linked event title, place name and time', result.error?.message);
      result = await guestRsvp(token, 'going');
      ok(!result.error && result.data === 'saved', 'anon with the link can RSVP', result.error?.message);
      result = await guestRsvp(token, 'not_going');
      ok(!result.error && result.data === 'saved', 'guest can update their own response with their response token');
      result = await readHang(host);
      const replies = result.data?.event_rsvps ?? [];
      const guests = replies.filter(rsvp => rsvp.user_id === null);
      ok(!result.error && replies.some(rsvp => rsvp.user_id === SPORTS_ID) &&
        guests.length === 1 && guests[0].display_name === 'Demo guest' && guests[0].status === 'not_going',
      'only one guest response is stored alongside the member RSVP', result.error?.message);
      result = await readHang(sports);
      ok(!result.error && result.data?.rsvps_visible === false && result.data.event_rsvps.length === 1 &&
        result.data.event_rsvps[0].user_id === SPORTS_ID, 'circle member sees only their own RSVP');
      const added = await host.from('circle_members').insert({ circle_id: C_SPORTS, user_id: GAMES_ID });
      ok(!added.error, 'host adds a second member to the test hang’s circle', added.error?.message);
      try {
        result = await readHang(games);
        ok(!result.error && result.data?.event_rsvps.length === 0, 'second member sees no responses with sharing off');
        result = await setRsvpVisibility(host, true);
        ok(!result.error && result.data?.[0]?.rsvps_visible === true, 'host enables RSVP visibility');
        result = await readHang(games);
        const shared = result.data?.event_rsvps ?? [];
        ok(!result.error && shared.length === 2 &&
          shared.some(rsvp => rsvp.user_id === SPORTS_ID && rsvp.display_name && rsvp.status === 'not_going') &&
          shared.some(rsvp => rsvp.user_id === null && rsvp.display_name === 'Demo guest' && rsvp.status === 'not_going'),
        'second member sees names and statuses for both member and guest RSVPs with sharing on');
        result = await outsider.from('event_rsvps').select('id').eq('event_id', hang.id);
        ok(!result.error && result.data?.length === 0, 'sharing RSVPs does not expose them to outsiders');
        result = await publicEvent(token);
        ok(!result.error && result.data?.length === 1 &&
          Object.keys(result.data[0]).sort().join(',') === 'place_name,starts_at,title',
        'public RPC still excludes RSVPs and visibility settings while sharing is on');
        result = await setRsvpVisibility(host, false);
        ok(!result.error && result.data?.[0]?.rsvps_visible === false, 'host can turn RSVP visibility back off');
        result = await readHang(games);
        ok(!result.error && result.data?.event_rsvps.length === 0, 'turning sharing off hides other responses again');

        console.log('\n10. Per-hang guest RSVP limit');
        result = await setGuestLimit(host, 0);
        ok(!!result.error, 'the guest RSVP limit cannot be less than one');
        result = await setGuestLimit(host, 501);
        ok(!!result.error, 'the guest RSVP limit cannot exceed 500');
        result = await setGuestLimit(host, 2);
        ok(!result.error && result.data?.[0]?.guest_rsvp_limit === 2, 'host sets the guest RSVP limit for a hang');
        const contenders = await Promise.all([
          guestRsvp(token, 'going', randomUUID()),
          guestRsvp(token, 'going', randomUUID()),
        ]);
        ok(contenders.every(x => !x.error) && contenders.map(x => x.data).sort().join(',') === 'full,saved',
          'only one of two simultaneous new guests gets the last slot; member RSVPs do not count');
        result = await guestRsvp(token, 'going');
        ok(!result.error && result.data === 'saved', 'existing guest can change their response when the hang is full');
        result = await readHang(host);
        const cappedGuests = (result.data?.event_rsvps ?? []).filter(rsvp => rsvp.user_id === null);
        ok(!result.error && cappedGuests.length === 2 && cappedGuests.every(rsvp => rsvp.status === 'going'),
          'host sees exactly two guest responses including the existing guest’s change');
        result = await games.from('event_rsvps').insert(rsvp).select('id').single();
        ok(!result.error && !!result.data, 'circle member can RSVP after the guest limit is reached', result.error?.message);
      } finally {
        if (!added.error) {
          const { error } = await host.from('circle_members').delete().eq('circle_id', C_SPORTS).eq('user_id', GAMES_ID);
          ok(!error, 'host removes the temporary Sports member', error?.message);
        }
      }
      result = await link(host, false);
      ok(!result.error && result.data === null, 'host disables the link');
      result = await publicEvent(token);
      ok(!result.error && result.data?.length === 0, 'disabled token no longer reveals event details');
      result = await guestRsvp(token, 'going');
      ok(!result.error && result.data === 'unavailable', 'disabled token no longer accepts RSVPs');
      result = await link(host, true);
      ok(!result.error && !!result.data && result.data !== token, 're-enabling issues a fresh link');
    }

    const remove = await host.from('circle_members').delete().eq('circle_id', C_SPORTS).eq('user_id', SPORTS_ID);
    try {
      result = await readHang(sports);
      const response = await sports.from('event_rsvps').select('id').eq('event_id', hang.id);
      ok(!remove.error && !result.error && !result.data && !response.error && response.data?.length === 0,
        'removed member loses direct access to event and RSVP');
    } finally {
      const { error } = await host.from('circle_members').insert({ circle_id: C_SPORTS, user_id: SPORTS_ID });
      ok(!error, 'host restores Sports demo membership', error?.message);
    }
  } finally {
    const { error } = await host.from('events').delete().eq('id', hang.id);
    ok(!error, 'host cleans up planned hang and responses', error?.message);
  }
}


console.log('\n10. Event audiences: friends, friend of a friend, public, RSVP limit');
{
  const base = { title: 'Test audience hang', place_name: 'Demo hall', starts_at: new Date(Date.now() + 86400000).toISOString(), circle_id: C_GAMES };
  const sees = async (c, id) => ((await c.from('events').select('id').eq('id', id)).data || []).length === 1;
  let res = await host.from('events').insert({ title: base.title, place_name: base.place_name, starts_at: base.starts_at, circle_id: C_GAMES }).select('id');
  ok(!!res.error, 'an event cannot be created without choosing an audience');
  res = await host.from('events').insert({ ...base, audience: 'fof' }).select('id');
  ok(!!res.error, 'friend of a friend needs a reach and an RSVP limit');
  const mk = async (extra) => (await host.from('events').insert({ ...base, ...extra }).select('id').single()).data?.id;
  const evF = await mk({ audience: 'friends' });
  const evO = await mk({ audience: 'fof', fof_depth: 1, rsvp_limit: 1 });
  const evP = await mk({ audience: 'public' });
  ok(!!evF && !!evO && !!evP, 'host creates one event per audience');
  ok(await sees(games, evF) && !(await sees(sports, evF)) && !(await sees(outsider, evF)), 'friends: only the Game Night gang sees it');
  ok(await sees(games, evO) && await sees(sports, evO), 'friend of a friend: Sports member one step out (via Hana) sees it');
  ok(!(await sees(outsider, evO)), 'friend of a friend: outsider with no shared gang does not');
  ok(await sees(outsider, evP) && await sees(sports, evP), 'public: any signed-in person sees it');
  res = await anon.from('events').select('id').eq('id', evP);
  ok(!!res.error || (res.data || []).length === 0, 'public: anon still cannot list events');
  res = await games.from('event_rsvps').insert({ event_id: evO, status: 'going' }).select('id');
  ok(!res.error, 'first RSVP fits under the limit', res.error?.message);
  res = await sports.from('event_rsvps').insert({ event_id: evO, status: 'going' }).select('id');
  ok(!!res.error, 'RSVP past the limit is refused by the database');
  res = await sports.from('event_rsvps').insert({ event_id: evO, status: 'not_going' }).select('id');
  ok(!res.error, 'declining still works when the hang is full', res.error?.message);
  res = await outsider.from('event_rsvps').insert({ event_id: evF, status: 'going' }).select('id');
  ok(!!res.error, 'outsider cannot RSVP to a friends-only hang');
  res = await host.from('events').update({ audience: 'public' }).eq('id', evF).select('id');
  ok((res.data || []).length === 1 && await sees(outsider, evF), 'host can widen the audience later');
  res = await sports.from('events').update({ audience: 'public' }).eq('id', evO).select('id');
  ok(!res.error && (res.data || []).length === 0, 'non-host cannot change the audience');
  await host.from('events').delete().in('id', [evF, evO, evP]);
}


console.log('\n11. Group-chat gang links: multi-use, capped, revocable');
{
  await host.from('circles').delete().like('name', 'Test group link%');
  const { data: gg } = await host.from('circles').insert({ name: 'Test group link ' + Date.now() % 10000 }).select('id').single();
  const GG = gg.id;
  let res = await sports.from('circle_invites').insert({ circle_id: GG, max_uses: 5 }).select('id');
  ok(!!res.error, 'non-member cannot make a group link');
  res = await host.from('circle_invites').insert({ circle_id: GG, max_uses: 51 }).select('id');
  ok(!!res.error, 'group links are capped at 50 uses');
  res = await host.from('circle_invites').insert({ circle_id: GG, max_uses: 2 }).select('id, code').single();
  ok(!res.error && !!res.data?.code, 'leader makes a 2-use group link', res.error?.message);
  const code = res.data?.code;
  res = await anon.rpc('accept_circle_invite', { p_code: code });
  ok(!!res.error, 'anon cannot use a group link');
  res = await sports.rpc('accept_circle_invite', { p_code: code });
  ok(!res.error && res.data === GG, 'first chat member joins', res.error?.message);
  res = await sports.rpc('accept_circle_invite', { p_code: code });
  ok(!res.error, 'tapping again as a member is harmless');
  res = await host.from('circle_invites').select('use_count').eq('code', code).single();
  ok(res.data?.use_count === 1, 'repeat taps do not use up the link', JSON.stringify(res.data));
  res = await games.rpc('accept_circle_invite', { p_code: code });
  ok(!res.error, 'second chat member joins');
  res = await outsider.rpc('preview_circle_invite', { p_code: code });
  ok(res.data?.[0]?.status === 'used', 'a full link previews as used to the next person');
  res = await outsider.rpc('accept_circle_invite', { p_code: code });
  ok(!!res.error, 'a full group link refuses the next person');
  res = await host.from('circle_members').select('user_id').eq('circle_id', GG);
  ok((res.data || []).length === 2, 'exactly the two who used it joined');
  res = await host.from('circle_invites').insert({ circle_id: GG, max_uses: 5 }).select('id, code').single();
  await host.from('circle_invites').update({ revoked_at: new Date().toISOString() }).eq('id', res.data.id);
  res = await outsider.rpc('accept_circle_invite', { p_code: res.data.code });
  ok(!!res.error, 'a revoked group link refuses everyone');
  res = await sports.from('circle_invites').select('code').eq('circle_id', GG);
  ok((res.data || []).length === 0, 'plain members cannot read the gang\'s invite codes');
  await host.from('circles').delete().eq('id', GG);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
