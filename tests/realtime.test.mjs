// Realtime authorization: who may listen to which private topic. (Pings carry no data; this checks joins.)
// Run: node tests/realtime.test.mjs
import { login, ok, done, IDS } from './lib.mjs';

const join = (c, topic) => new Promise(resolve => {
  const ch = c.channel(topic, { config: { private: true } });
  const t = setTimeout(() => resolve({ ch, status: 'TIMEOUT' }), 8000);
  ch.subscribe((st) => { if (st !== 'CLOSED') { clearTimeout(t); resolve({ ch, status: st }); } });
});
async function setup(email) { const c = await login(email); const { data } = await c.auth.getSession(); await c.realtime.setAuth(data.session.access_token); return c; }

const host = await setup('host@motion.demo');
const sam = await setup('sports@motion.demo');
const oz = await setup('outsider@motion.demo');

let r = await join(sam, 'circle:' + IDS.cSports); ok(r.status === 'SUBSCRIBED', 'Sports member may listen to circle:Sports', r.status);
const samCh = r.ch;
r = await join(oz, 'circle:' + IDS.cSports); ok(r.status !== 'SUBSCRIBED', 'outsider is refused circle:Sports', r.status);
r = await join(sam, 'circle:' + IDS.cGames); ok(r.status !== 'SUBSCRIBED', 'Sports member is refused circle:Game Night', r.status);
r = await join(oz, 'user:' + IDS.host); ok(r.status !== 'SUBSCRIBED', "outsider is refused the host's user topic", r.status);
r = await join(host, 'user:' + IDS.host); ok(r.status === 'SUBSCRIBED', 'host may listen to own user topic', r.status);

// A share produces an empty ping for the member.
let got = null;
sam.removeChannel(samCh);
const fresh = sam.channel('circle:' + IDS.cSports, { config: { private: true } }).on('broadcast', { event: 'changed' }, (m) => { got = m; });
await new Promise(res => fresh.subscribe(st => st === 'SUBSCRIBED' && res()));
const { data: tmp } = await host.from('spots').insert({ name: 'Test live ' + Date.now() % 100000 }).select('id').single();
const { data: ci } = await host.rpc('share_check_in', { p_spot_id: tmp.id, p_circle_ids: [IDS.cSports], p_message: 'Test: realtime', p_minutes: 5 });
for (let i = 0; i < 50 && !got; i++) await new Promise(r => setTimeout(r, 100));
ok(!!got, 'member receives a ping when the host shares');
ok(got && Object.keys(got.payload ?? {}).every(k => k === 'id') && got.payload?.id !== ci && got.payload?.id !== tmp.id, 'ping carries no app data (only the Realtime message id)', JSON.stringify({ payload: got?.payload, ci, spot: tmp.id }));
await host.from('spots').delete().eq('id', tmp.id);
for (const c of [host, sam, oz]) c.removeAllChannels();
done();
setTimeout(() => process.exit(1), 30000).unref();
