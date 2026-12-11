// Realtime in the browser: friend's open feed updates without reload on share and stop; outsider stays empty.
import { createRequire } from 'node:module';
import { login, IDS } from './lib.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${n}`); };
async function open(name) {
  const ctx = await browser.newContext({ ...devices['iPhone 15'] }); const p = await ctx.newPage();
  await p.goto(BASE); await p.getByRole('button', { name: 'Try the demo' }).click(); await p.getByRole('button', { name: new RegExp('^' + name + ' ') }).click();
  await p.getByText('Happening now').waitFor(); await p.waitForFunction(() => !document.querySelector('.skeleton'));
  return { ctx, p };
}
const sam = await open('Sam'); const oz = await open('Oz');
await sam.p.getByText('Live', { exact: true }).waitFor({ timeout: 15000 }).then(() => ok(true, 'friend shows Live badge'), () => ok(false, 'friend shows Live badge'));
const host = await login('host@motion.demo');
const msg = 'Live test ' + Date.now() % 1000;
const t0 = Date.now();
const { data: ci } = await host.rpc('share_check_in', { p_spot_id: IDS.spotPickle, p_circle_ids: [IDS.cSports], p_message: msg, p_minutes: 5 });
await sam.p.getByText(msg).waitFor({ timeout: 8000 }).then(() => ok(true, `friend sees the share without reloading (${Date.now() - t0} ms)`), () => ok(false, 'friend sees the share without reloading'));
await host.from('check_ins').update({ ended_at: new Date().toISOString() }).eq('id', ci);
const t1 = Date.now();
await sam.p.getByText(msg).waitFor({ state: 'detached', timeout: 8000 }).then(() => ok(true, `stop removes it without reloading (${Date.now() - t1} ms)`), () => ok(false, 'stop removes it without reloading'));
ok(await oz.p.getByText(msg).count() === 0, 'outsider never saw it');
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
