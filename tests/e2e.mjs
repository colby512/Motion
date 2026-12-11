// Browser end-to-end flow on an iPhone viewport + demo recording.
// Usage: BASE_URL=http://localhost:4173 node tests/e2e.mjs  [--record]
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:4173';
const OUT = process.env.OUT_DIR || new URL('../artifacts/', import.meta.url).pathname;
const record = process.argv.includes('--record');
mkdirSync(OUT, { recursive: true });
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });
const iphone = { ...devices['iPhone 15'] };
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${n}`); };

async function person(email, opts = {}) {
  const ctx = await browser.newContext({ ...iphone, ...opts });
  const page = await ctx.newPage();
  await page.goto(BASE);
  const nm = { host: 'Hana', sports: 'Sam', games: 'Gia', outsider: 'Oz' }[email.split('@')[0]];
  const demo = page.getByRole('button', { name: 'Try the demo' });
  await demo.waitFor();
  if (email.startsWith('host@')) {
    ok(await page.getByRole('button', { name: /^Hana / }).count() === 0, 'demo accounts start hidden');
  }
  await demo.click();
  await page.getByRole('button', { name: new RegExp('^' + nm + ' ') }).click();
  await page.getByText('Happening now').waitFor();
  await page.waitForFunction(() => !document.querySelector('.skeleton'));
  await page.waitForTimeout(400);
  return { ctx, page };
}
const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.png` });

// Clean slate: host ends any live check-ins left from earlier runs.
const host = await person('host@motion.demo', record ? { recordVideo: { dir: OUT, size: { width: 393, height: 852 } } } : {});
const hp = host.page;
while (await hp.getByRole('button', { name: 'Stop sharing' }).count()) {
  await hp.getByRole('button', { name: 'Stop sharing' }).first().click(); await hp.waitForTimeout(800);
}
await shot(hp, '01-host-home');

console.log('Host check-in flow');
await hp.getByRole('button', { name: 'Check in', exact: true }).click();
await hp.getByRole('radio', { name: /Pickleball courts/ }).click();
await hp.getByRole('button', { name: 'Next' }).click();
ok(await hp.getByRole('checkbox', { checked: true }).count() === 0, 'no circle preselected');
ok(await hp.getByRole('button', { name: 'Next' }).isDisabled(), 'cannot continue without choosing a circle');
await hp.getByRole('checkbox', { name: /Sports/ }).click();
await hp.getByRole('button', { name: 'Next' }).click();
await hp.getByRole('button', { name: 'Need a fourth' }).click();
await hp.getByLabel('Invite note (optional)').fill('Bring a paddle if you have one');
await hp.getByRole('button', { name: 'Next' }).click();
ok(await hp.getByRole('button', { name: '45 min' }).getAttribute('aria-pressed') === 'true', '45 min is the default');
await hp.getByRole('button', { name: 'Next' }).click();
ok(await hp.getByText('Who can see this: 1 person').isVisible(), 'preview shows exactly 1 person');
ok(await hp.locator('.preview li', { hasText: 'Sam' }).isVisible(), 'preview names Sam');
await shot(hp, '02-host-preview');
await hp.getByRole('button', { name: /Share with 1 person/ }).click();
await hp.getByText('Sharing', { exact: true }).waitFor();
ok(await hp.getByText(/Visible to Sports · 1 person/).isVisible(), 'host card shows audience');
ok(/\d+:\d\d/.test(await hp.locator('.card.mine .countdown').innerText()), 'countdown is running');
await shot(hp, '03-host-sharing');

console.log('Friend + outsider views');
const sam = await person('sports@motion.demo');
ok(await sam.page.getByText('Pickleball courts').isVisible(), 'Sports friend sees Pickleball check-in');
ok(await sam.page.getByText('Need a fourth').isVisible(), 'Sports friend sees why to join');
await shot(sam.page, '04-friend-sees');
await sam.page.getByRole('button', { name: 'I’m coming' }).click();
await sam.page.getByRole('button', { name: /You’re coming/ }).waitFor();
ok(true, 'Sports friend taps I’m coming');
await shot(sam.page, '05-friend-coming');

const gia = await person('games@motion.demo');
ok(await gia.page.getByText('Pickleball courts').count() === 0, 'Game Night friend does not see Sports check-in');
const oz = await person('outsider@motion.demo');
ok(await oz.page.getByText('Pickleball courts').count() === 0, 'outsider sees nothing');
await shot(oz.page, '06-outsider-empty');

console.log('Host sees response, stops sharing');
await hp.reload(); await hp.getByText('Sharing', { exact: true }).first().waitFor();
await hp.getByText('Coming: Sam').waitFor({ timeout: 8000 }).then(() => ok(true, 'host sees “Coming: Sam”'), () => ok(false, 'host sees “Coming: Sam”'));
await shot(hp, '07-host-coming');
await hp.getByRole('button', { name: 'Stop sharing' }).click();
await hp.getByText('Sharing', { exact: true }).waitFor({ state: 'detached' });
ok(true, 'host stopped sharing');
await sam.page.reload(); await sam.page.getByText('Happening now').waitFor(); await sam.page.waitForFunction(() => !document.querySelector('.skeleton')); await sam.page.waitForTimeout(400);
ok(await sam.page.getByText('Pickleball courts').count() === 0, 'friend feed drops the check-in after refresh');

// Leave the Game Night demo live for anyone opening the preview.
await hp.getByRole('button', { name: 'Check in', exact: true }).click();
await hp.getByRole('radio', { name: /Mahjong/ }).click();
await hp.getByRole('button', { name: 'Next' }).click();
await hp.getByRole('checkbox', { name: /Game Night/ }).click();
await hp.getByRole('button', { name: 'Next' }).click();
await hp.getByRole('button', { name: 'One seat open' }).click();
await hp.getByLabel('Invite note (optional)').fill('Beginners welcome');
await hp.getByRole('button', { name: 'Next' }).click();
await hp.getByRole('button', { name: '2 hrs' }).click();
await hp.getByRole('button', { name: 'Next' }).click();
await hp.getByRole('button', { name: /Share with 1 person/ }).click();
await hp.getByText('Sharing', { exact: true }).waitFor();
await gia.page.reload(); await gia.page.getByText('Mahjong night').first().waitFor({ timeout: 8000 })
  .then(() => ok(true, 'Game Night friend sees Mahjong · One seat open'), () => ok(false, 'Game Night friend sees Mahjong'));
await shot(gia.page, '08-gamenight-friend');

for (const p of [host, sam, gia, oz]) await p.ctx.close();
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
