// Browser flow for circles: create → invite link → outsider signs in via link → joins → sees a check-in
// → leaves → loses it; usual-circle suggestion; delete circle.
// Usage: BASE_URL=http://localhost:4173 node tests/e2e-circles.mjs
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:4173';
const OUT = process.env.OUT_DIR || new URL('../artifacts/circles/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${n}`); };
const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.png` });
const CIRCLE = `Test Run club ${Date.now() % 10000}`;

async function ctxFor() {
  const ctx = await browser.newContext({ ...devices['iPhone 15'], permissions: ['clipboard-read', 'clipboard-write'] });
  return { ctx, page: await ctx.newPage() };
}
async function signIn(page, name) {
  await page.getByRole('button', { name: 'Try the demo' }).click();
  await page.getByRole('button', { name: new RegExp('^' + name + ' ') }).click();
}
// Home is loaded when the skeletons are gone.
const ready = async (page) => { await page.getByText('Happening now').waitFor(); await page.waitForFunction(() => !document.querySelector('.skeleton')); await page.waitForTimeout(300); };

const host = await ctxFor(); const hp = host.page;
await hp.goto(BASE); await signIn(hp, 'Hana'); await ready(hp);
// Clean slate
while (await hp.getByRole('button', { name: 'Stop sharing' }).count()) { await hp.getByRole('button', { name: 'Stop sharing' }).first().click(); await hp.waitForTimeout(700); }

console.log('Create circle + invite link');
await hp.getByLabel('New gang name').fill(CIRCLE);
await hp.getByRole('button', { name: 'Create', exact: true }).click();
await hp.getByRole('dialog').getByText('Members · 0').waitFor();
ok(true, 'new circle opens its manage sheet');
await hp.getByRole('button', { name: 'Create invite link' }).click();
await hp.getByText('Unused link').waitFor();
await hp.getByRole('button', { name: 'Share', exact: true }).click();
await hp.getByRole('button', { name: 'Copied' }).waitFor();
const link = await hp.evaluate(() => navigator.clipboard.readText());
ok(/\/join\/[A-Za-z0-9_-]{20,}$/.test(link), 'invite link copied');
await shot(hp, '01-manage-circle');
await hp.getByRole('button', { name: 'Done' }).click();

console.log('Outsider opens link, signs in, joins');
const oz = await ctxFor(); const op = oz.page;
await op.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
ok(await op.getByText('Sign in to see your gang invite.').isVisible(), 'signed-out visitor is asked to sign in first');
await signIn(op, 'Oz');
await op.getByText(`Hana invited you to ${CIRCLE}`).waitFor();
ok(true, 'join screen names inviter and circle');
await shot(op, '02-join');
await op.getByRole('button', { name: `Join ${CIRCLE}` }).click();
await op.getByText('Gangs you\'re in').waitFor();
ok(await op.getByText(CIRCLE).isVisible(), 'circle listed under “Gangs you’re in”');

console.log('Host shares with the new circle, remembers it for the spot');
await hp.reload(); await ready(hp);
ok(await hp.getByRole('button', { name: new RegExp(CIRCLE) }).getByText('Oz').isVisible(), 'host sees Oz in the circle');
await hp.getByRole('button', { name: 'Check in', exact: true }).click();
await hp.getByRole('radio', { name: /Riverside run loop/ }).click();
await hp.getByRole('button', { name: 'Next' }).click();
await hp.getByRole('checkbox', { name: new RegExp(CIRCLE) }).click();
await hp.getByRole('checkbox', { name: /Suggest these next time/ }).click();
await hp.getByRole('button', { name: 'Next' }).click();
await hp.getByRole('button', { name: 'Come say hi' }).click();
await hp.getByRole('button', { name: 'Next' }).click();
await hp.getByRole('button', { name: 'Next' }).click();
await hp.getByRole('button', { name: /Share with 1 person/ }).click();
await hp.getByText('Sharing', { exact: true }).waitFor();

await op.reload(); await ready(op);
ok(await op.getByText('Riverside run loop').isVisible(), 'new member sees the check-in');
await shot(op, '03-member-sees');

console.log('Usual circle is suggested, not preselected');
await hp.getByRole('button', { name: 'Check in', exact: true }).click();
await hp.getByRole('radio', { name: /Riverside run loop/ }).click();
await hp.getByRole('button', { name: 'Next' }).click();
ok(await hp.getByRole('checkbox', { checked: true }).count() === 0, 'nothing preselected even with a usual circle');
const useUsual = hp.getByRole('button', { name: new RegExp(`Use your usual.*${CIRCLE}`) });
ok(await useUsual.isVisible(), 'one-tap “use your usual” suggestion shown');
await shot(hp, '04-usual-suggestion');
await useUsual.click();
ok(await hp.getByRole('checkbox', { name: new RegExp(CIRCLE), checked: true }).count() === 1, 'tapping the suggestion selects the circle');
await hp.getByRole('button', { name: 'Cancel' }).click();

console.log('Leave');
await op.getByRole('button', { name: `Leave ${CIRCLE}` }).click();
await op.getByText('Gangs you\'re in').waitFor({ state: 'detached' });
await op.reload(); await ready(op);
ok(await op.getByText('Riverside run loop').count() === 0, 'after leaving, the check-in is gone');

console.log('Used link cannot be reused');
const gia = await ctxFor();
await gia.page.goto(link.replace(/^https?:\/\/[^/]+/, BASE)); await signIn(gia.page, 'Gia');
await gia.page.getByText('This invite link was already used').waitFor();
ok(true, 'a second person sees “already used”');

console.log('Host stops and deletes the circle');
await hp.getByRole('article', { name: /Riverside/ }).getByRole('button', { name: 'Stop sharing' }).click();
await hp.getByRole('button', { name: new RegExp(CIRCLE) }).click();
await hp.getByRole('button', { name: `Delete ${CIRCLE}` }).click();
await hp.getByRole('button', { name: 'Delete gang' }).click();
await hp.getByRole('dialog').waitFor({ state: 'detached' });
await hp.waitForTimeout(800);
ok(await hp.getByText(CIRCLE).count() === 0, 'circle deleted');

for (const c of [host, oz, gia]) await c.ctx.close();
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
