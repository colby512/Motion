// Game links: a friend with no account takes an open spot in a live check-in.
// Run: node tests/game-link.test.mjs   (needs migration 20261228230000_game_links.sql)
import { randomUUID } from 'node:crypto';
import { client, login, ok, done, IDS } from './lib.mjs';

const host = await login('host@motion.demo');
const sports = await login('sports@motion.demo');
const outsider = await login('outsider@motion.demo');
const anon = client();
const PLACE = 'Test courts ' + Date.now() % 100000, NOTE = 'Court 3, by the fence', WHY = 'At Test courts, need two';

const { data: spot, error: spotErr } = await host.from('spots').insert({ name: PLACE }).select('id').single();
if (spotErr) throw new Error('could not create test spot: ' + spotErr.message);
const share = async () => (await host.rpc('share_check_in', {
  p_spot_id: spot.id, p_circle_ids: [IDS.cSports], p_message: WHY, p_invite_note: NOTE, p_minutes: 45 })).data;
const ci = await share();
const look = async (code, guest = null, c = anon) => {
  const { data, error } = await c.rpc('preview_game_link', { p_code: code, p_guest_token: guest });
  if (error) throw new Error('preview: ' + error.message);
  return data[0];
};
const take = (code, guest, name = 'Ana', minutes = 10, c = anon) =>
  c.rpc('take_game_spot', { p_code: code, p_guest_token: guest, p_name: name, p_minutes: minutes });
const link = async (c, id = ci) => (await c.from('game_links').select('check_in_id, spots, taken, closed_at').eq('check_in_id', id)).data?.[0];
const guests = async (c, id = ci) => (await c.from('game_guests').select('id, name, arrives_at').eq('check_in_id', id)).data ?? [];
let r;

try {
  console.log('\n1. Only the host turns a link on');
  ok(!(await link(host)), 'a new check-in has no link');
  for (const [who, c] of [['friend', sports], ['outsider', outsider], ['anon', anon]]) {
    r = await c.rpc('open_game_link', { p_check_in_id: ci, p_more: 2 });
    ok(!!r.error, `${who} cannot turn on a link`);
  }
  r = await host.rpc('open_game_link', { p_check_in_id: ci, p_more: 0 });
  ok(!!r.error, 'the host has to ask for at least one person');
  r = await host.rpc('open_game_link', { p_check_in_id: ci, p_more: 2 });
  const code = r.data;
  ok(!r.error && /^[\w-]{22,24}$/.test(code), 'host gets a random code', r.error?.message);
  r = await host.rpc('game_link_code', { p_check_in_id: ci });
  ok(r.data === code, 'host can read the code again');
  r = await sports.rpc('game_link_code', { p_check_in_id: ci });
  ok(!r.error && !r.data, 'a friend cannot read the code');
  r = await host.from('game_links').select('code').eq('check_in_id', ci);
  ok(!!r.error, 'the code is not selectable, even by the host');

  console.log('\n2. What the link shows before you take a spot');
  const a = randomUUID(), b = randomUUID(), late = randomUUID();
  r = await look(code);
  ok(r.status === 'open' && r.host_name === 'Hana' && r.spots_left === 2 && !!r.ends_at, 'first name, spots left and end time', JSON.stringify(r));
  ok(r.place === null && r.note === null && r.check_in_id === null, 'no place, note or id');
  const raw = JSON.stringify(r);
  ok(!raw.includes(PLACE) && !raw.includes(NOTE) && !raw.includes(WHY), 'nothing the host wrote leaks');
  ok((await look('x'.repeat(22))) === undefined, 'a wrong code shows nothing');
  ok((await look(ci)) === undefined, 'the check-in id is not a code');
  for (const t of ['game_links', 'game_guests', 'check_ins', 'spots']) {
    r = await anon.from(t).select('*').limit(1);
    ok(!!r.error || r.data.length === 0, `anon reads nothing from ${t}`);
  }
  r = await anon.from('game_guests').insert({ check_in_id: ci, guest_token: a, name: 'Ana', arrives_at: new Date().toISOString() });
  ok(!!r.error, 'anon cannot insert a guest directly');

  console.log('\n3. Taking a spot');
  ok(!!(await take(code, a, '  ')).error, 'a name is required');
  ok(!!(await take(code, a, 'x'.repeat(41))).error, 'long names are refused');
  ok(!!(await take(code, a, 'Ana', 500)).error, 'arrival has to be within 2 hours');
  ok((await take('x'.repeat(22), a)).data === 'unknown', 'a wrong code takes nothing');
  r = await take(code, a);
  ok(r.data === 'in', 'a friend with no account takes a spot', r.error?.message);
  ok((await take(code, a)).data === 'in' && (await link(host)).taken === 1, 'tapping twice uses one spot');
  r = await look(code, a);
  ok(r.status === 'in' && r.place === PLACE && r.note === NOTE && !!r.arrives_at, 'now they see the place and note', JSON.stringify(r));
  r = await look(code, b);
  ok(r.status === 'open' && r.spots_left === 1 && r.place === null, 'someone else still does not');

  console.log('\n4. Who sees guests');
  r = await guests(host);
  ok(r.length === 1 && r[0].name === 'Ana', 'host sees the name');
  ok((await guests(sports)).length === 0, 'a friend in the gang does not see guest names');
  ok((await guests(outsider)).length === 0, 'an outsider does not');
  r = await host.from('game_guests').select('guest_token').eq('check_in_id', ci);
  ok(!!r.error, 'guest tokens are not selectable');
  r = await link(sports);
  ok(r?.spots === 2 && r.taken === 1, 'a friend sees how many spots are left');
  ok(!(await link(outsider)), 'an outsider does not');

  console.log('\n5. One shared count, no overbooking');
  r = await look(code, null, sports);
  ok(r.status === 'member' && r.check_in_id === ci && r.place === null, 'a signed-in friend is sent to Motion instead');
  ok((await take(code, randomUUID(), 'Sam', 5, sports)).data === 'member', 'and cannot also take a guest spot');
  r = await look(code, null, outsider);
  ok(r.status === 'open' && r.check_in_id === null, 'a signed-in outsider is treated like any guest');
  r = await sports.from('check_in_responses').insert({ check_in_id: ci });
  ok(!r.error && (await link(host)).taken === 2, "a friend's I'm coming takes a spot", r.error?.message);
  ok((await take(code, b, 'Ben')).data === 'full', 'the next tap is told it is full');
  r = await look(code, b);
  ok(r.status === 'full' && r.place === null && r.ends_at === null, 'and learns nothing about where');
  ok((await look(code, a)).status === 'in', 'people already in keep their page');
  await sports.from('check_in_responses').delete().eq('check_in_id', ci).eq('user_id', IDS.sports);
  ok((await look(code, b)).status === 'open', 'the spot opens again when a friend drops out');
  const race = await Promise.all(Array.from({ length: 6 }, (_, i) => take(code, randomUUID(), 'Racer ' + i)));
  ok(race.filter(x => x.data === 'in').length === 1 && race.filter(x => x.data === 'full').length === 5, 'six taps at once: one gets in', JSON.stringify(race.map(x => x.data)));
  await host.rpc('close_game_link', { p_check_in_id: ci });
  await anon.rpc('leave_game_spot', { p_code: code, p_guest_token: a });
  ok((await look(code, b)).status === 'closed', 'a full game can be closed, and stays closed when someone drops out');
  await host.rpc('open_game_link', { p_check_in_id: ci, p_more: 1 });
  await take(code, a);
  r = await sports.from('check_in_responses').insert({ check_in_id: ci });
  ok(!!r.error && /full/.test(r.error.message), "a friend can't say I'm coming to a full game");

  console.log('\n6. Leaving, removing and closing');
  await anon.rpc('leave_game_spot', { p_code: code, p_guest_token: a });
  r = await look(code, a);
  ok(r.status === 'open' && r.place === null, 'leaving hides the place and opens the spot');
  await take(code, late, 'Lia');
  const lia = (await guests(host)).find(g => g.name === 'Lia');
  ok(!!(await sports.rpc('remove_game_guest', { p_guest_id: lia.id })).error, 'a friend cannot remove a guest');
  ok(!!(await anon.rpc('remove_game_guest', { p_guest_id: lia.id })).error, 'anon cannot remove a guest');
  r = await host.rpc('remove_game_guest', { p_guest_id: lia.id });
  ok(!r.error, 'the host can', r.error?.message);
  r = await look(code, late);
  ok(r.status === 'removed' && r.place === null, 'a removed guest no longer sees the place');
  ok((await take(code, late, 'Lia')).data === 'removed', 'and cannot take another spot from that browser');
  await take(code, a);
  ok(!!(await sports.rpc('close_game_link', { p_check_in_id: ci })).error, 'a friend cannot close the link');
  await host.rpc('open_game_link', { p_check_in_id: ci, p_more: 1 });
  await host.rpc('close_game_link', { p_check_in_id: ci });
  ok((await look(code, b)).status === 'closed' && (await take(code, b)).data === 'closed', 'a closed link takes nobody');
  ok((await look(code, a)).place === PLACE, 'guests who are in keep their page');
  r = await host.rpc('open_game_link', { p_check_in_id: ci, p_more: 1 });
  ok(r.data === code && (await look(code, b)).status === 'open', 'the host can open it again');

  console.log('\n7. Stop sharing ends everything');
  await host.from('check_ins').update({ ended_at: new Date().toISOString() }).eq('id', ci);
  r = await look(code, a);
  ok(r.status === 'over' && Object.values(r).filter(v => v !== null).length === 1, 'the link says it is over and nothing else', JSON.stringify(r));
  ok((await take(code, b)).data === 'over', 'nobody can take a spot');
  ok((await guests(host)).length === 0, 'guest names are gone');
  ok(!!(await host.rpc('open_game_link', { p_check_in_id: ci, p_more: 1 })).error, 'an ended check-in cannot get a link');
} finally {
  await host.from('check_ins').delete().eq('id', ci);
  await host.from('spots').delete().eq('id', spot.id);
}
done();
