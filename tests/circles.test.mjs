// Circles, invites, leaving, and per-spot usual circles: API-level access tests.
// Run: node tests/circles.test.mjs  (creates and deletes its own "Test run club" circle)
import { login, client, ok, done, IDS } from './lib.mjs';

const host = await login('host@motion.demo');
const sam = await login('sports@motion.demo');
const gia = await login('games@motion.demo');
const oz = await login('outsider@motion.demo');
const anon = client();

// Clean up any leftovers from an aborted run.
await host.from('circles').delete().eq('owner_id', IDS.host).like('name', 'Test %');

console.log('\n1. Create and rename');
const { data: circle, error: ce } = await host.from('circles').insert({ name: 'Test run club' }).select('id, name').single();
ok(!ce && circle, 'host creates a circle', ce?.message);
let r = await host.from('circles').update({ name: 'Test run club (Sat)' }).eq('id', circle.id).select();
ok((r.data || []).length === 1, 'host renames own circle', r.error?.message);
r = await gia.from('circles').update({ name: 'pwned' }).eq('id', IDS.cGames).select();
ok((r.data || []).length === 0, "member cannot rename host's circle");
r = await host.from('circles').update({ owner_id: IDS.outsider }).eq('id', circle.id);
ok(!!r.error, 'owner_id is immutable');
r = await oz.from('circles').insert({ name: 'Test fake', owner_id: IDS.host });
ok(!!r.error, 'cannot create a circle owned by someone else');

console.log('\n2. Invites');
const { data: inv, error: ie } = await host.from('circle_invites').insert({ circle_id: circle.id }).select('id, code, expires_at').single();
ok(!ie && inv?.code?.length >= 20, 'host creates an invite with a long random code', ie?.message);
r = await oz.from('circle_invites').insert({ circle_id: circle.id });
ok(!!r.error, "outsider cannot create invites for host's circle");
r = await host.from('circle_invites').insert({ circle_id: circle.id, code: 'chosen-code' });
ok(!!r.error, 'owner cannot pick the code');
r = await host.from('circle_invites').insert({ circle_id: circle.id, expires_at: '2099-01-01' });
ok(!!r.error, 'owner cannot set expiry');
r = await oz.from('circle_invites').select('*');
ok((r.data || []).length === 0, 'outsider cannot list invites');
r = await sam.from('circle_invites').select('*');
ok((r.data || []).length === 0, 'member of other circles cannot list invites');
r = await anon.rpc('preview_circle_invite', { p_code: inv.code });
ok(!!r.error || (r.data || []).length === 0, 'signed-out visitors cannot preview an invite');
r = await oz.rpc('preview_circle_invite', { p_code: inv.code });
ok(r.data?.[0]?.circle_name === 'Test run club (Sat)' && r.data[0].status === 'ok', 'invitee previews circle name + inviter', JSON.stringify(r.data));
ok(r.data?.[0] && Object.keys(r.data[0]).sort().join() === 'circle_name,inviter_name,status', 'preview returns nothing beyond name, inviter, status');
r = await oz.rpc('preview_circle_invite', { p_code: 'not-a-real-code' });
ok((r.data || []).length === 0, 'unknown code previews nothing');
r = await host.rpc('accept_circle_invite', { p_code: inv.code });
ok(!!r.error, 'owner cannot accept own invite');

// Host shares a check-in with the new circle before Oz joins.
const { data: ci } = await host.rpc('share_check_in', { p_spot_id: IDS.spotPickle, p_circle_ids: [circle.id], p_message: 'Test: anyone for a run?', p_minutes: 30 });
r = await oz.from('check_ins').select('id').eq('id', ci);
ok((r.data || []).length === 0, 'before joining, invitee cannot read the circle check-in');

r = await oz.rpc('accept_circle_invite', { p_code: inv.code });
ok(!r.error && r.data === circle.id, 'invitee accepts', r.error?.message);
r = await oz.from('check_ins').select('id').eq('id', ci);
ok((r.data || []).length === 1, 'new member reads the active check-in');
r = await oz.from('circles').select('id, name').eq('id', circle.id);
ok((r.data || []).length === 1, 'new member sees the circle name');
r = await host.from('circle_members').select('user_id').eq('circle_id', circle.id);
ok((r.data || []).some(m => m.user_id === IDS.outsider), 'host sees the new member');
r = await gia.rpc('accept_circle_invite', { p_code: inv.code });
ok(!!r.error, 'a used invite cannot be reused');
r = await host.from('circle_invites').select('used_by').eq('id', inv.id).single();
ok(r.data?.used_by === IDS.outsider, 'invite records who used it');

const { data: inv2 } = await host.from('circle_invites').insert({ circle_id: circle.id }).select('id, code').single();
r = await host.from('circle_invites').update({ revoked_at: new Date().toISOString() }).eq('id', inv2.id).select();
ok((r.data || []).length === 1, 'host revokes an invite');
r = await gia.rpc('accept_circle_invite', { p_code: inv2.code });
ok(!!r.error, 'a revoked invite cannot be accepted');
r = await host.from('circle_invites').update({ used_at: null, used_by: null }).eq('id', inv.id);
ok(!!r.error, 'owner cannot reset a used invite');

console.log('\n3. Leave and remove');
r = await oz.from('circle_members').delete().eq('circle_id', circle.id).eq('user_id', IDS.outsider).select();
ok((r.data || []).length === 1, 'member leaves the circle', r.error?.message);
r = await oz.from('check_ins').select('id').eq('id', ci);
ok((r.data || []).length === 0, 'after leaving, check-in is gone');
r = await oz.from('circles').select('id').eq('id', circle.id);
ok((r.data || []).length === 0, 'after leaving, circle is hidden');
r = await sam.from('circle_members').delete().eq('circle_id', IDS.cGames).eq('user_id', IDS.games).select();
ok((r.data || []).length === 0, "a member cannot remove someone else");

console.log('\n4. Per-spot usual circles (suggestions only)');
r = await host.from('spot_usual_circles').insert({ spot_id: IDS.spotPickle, circle_id: circle.id });
ok(!r.error, 'host sets a usual circle for own spot', r.error?.message);
r = await host.from('spot_usual_circles').insert({ spot_id: IDS.spotPickle, circle_id: IDS.cOz });
ok(!!r.error, "host cannot use someone else's circle");
r = await oz.from('spot_usual_circles').insert({ spot_id: IDS.spotPickle, circle_id: IDS.cOz });
ok(!!r.error, "outsider cannot set usual circles on host's spot");
r = await sam.from('spot_usual_circles').select('*');
ok((r.data || []).length === 0, "friends cannot read the host's sharing preferences");

// Cleanup: end check-in, delete the test circle (cascades invites, members, usual circles).
await host.from('check_ins').update({ ended_at: new Date().toISOString() }).eq('id', ci);
r = await host.from('circles').delete().eq('id', circle.id).select();
ok((r.data || []).length === 1, 'host deletes the circle');
r = await host.from('spot_usual_circles').select('*').eq('circle_id', circle.id);
ok((r.data || []).length === 0, 'deleting a circle clears its usual-circle rows');
done();
