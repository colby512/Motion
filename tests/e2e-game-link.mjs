// Browser flow: the host makes a game link, a friend with no account takes the spot, a late tap is turned away.
// Usage: BASE_URL=http://localhost:4173 node tests/e2e-game-link.mjs   (needs Playwright; OUT_DIR saves screenshots)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:4173';
const OUT = process.env.OUT_DIR;
if (OUT) mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
let pass = 0, fail = 0, n = 0;
const ok = (c, name) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${name}`); };
const phone = async () => (await browser.newContext({ ...devices['iPhone 15'], colorScheme: process.env.DARK ? 'dark' : 'light' })).newPage();
const see = async (page, name) => {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  ok(!wide, `${name}: nothing wider than the phone`);
  if (OUT) await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png`, fullPage: true });
};

const host = await phone();
await host.goto(BASE);
await host.getByRole('button', { name: 'Try the demo' }).click();
await host.getByRole('button', { name: /^Hana / }).click();
await host.getByText('Happening now').waitFor();
await host.waitForFunction(() => !document.querySelector('.skeleton'));
while (await host.getByRole('button', { name: 'Stop sharing' }).count()) {
  await host.getByRole('button', { name: 'Stop sharing' }).first().click(); await host.waitForTimeout(800);
}
await host.getByRole('button', { name: /Pickleball courts/ }).click();
await host.getByRole('checkbox', { name: /Sports/ }).click();
await host.getByRole('button', { name: 'Next' }).click();
await host.getByRole('button', { name: 'Need a fourth' }).click();
await host.getByLabel('Invite note (optional)').fill('Court 3, by the fence');
await host.getByRole('button', { name: 'Next' }).click();
await host.getByRole('button', { name: 'Next' }).click();
await host.getByRole('button', { name: /^Share with/ }).click();
const game = host.getByRole('region', { name: 'Game link' });
await game.waitFor();
await see(host, 'host-before-link');
await game.getByRole('button', { name: '1 more' }).click();
await game.getByText('1 spot open').waitFor();
await game.getByText('Send the game link').waitFor();
await see(host, 'host-link-open');
const href = decodeURIComponent(await game.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'));
const url = href.match(/https?:\/\/\S+\/g\/[\w-]+/)?.[0];
ok(!!url, 'the prefilled message carries the game link');
ok(!/pickleball courts|court 3/i.test(href), 'the message does not say where');

const hostOnLink = await host.context().newPage();
await hostOnLink.goto(url);
await hostOnLink.getByRole('heading', { level: 1 }).waitFor();
ok(await hostOnLink.getByRole('heading', { name: 'This is your game link' }).isVisible(), 'the host opening their own link is told it is theirs');
ok(await hostOnLink.getByText('Hana needs one more right now').isVisible(), 'and what their friends see');
await see(hostOnLink, 'host-on-link');
await hostOnLink.close();

const ana = await phone(), ben = await phone();
await ana.goto(url); await ben.goto(url);
await ana.getByRole('heading', { name: 'Hana needs one more right now' }).waitFor();
ok(!/Pickleball courts|Court 3/.test(await ana.content()), 'the place is not in the page before taking a spot');
await see(ana, 'guest-open');
await ben.getByLabel('Your first name').fill('Ben');
await ana.getByLabel('Your first name').fill('Ana');
await ana.getByRole('button', { name: '5 min', exact: true }).click();
await ana.getByRole('button', { name: 'Take the spot' }).click();
await ana.getByRole('heading', { name: /Hana expects you by/ }).waitFor();
ok(await ana.getByText('Pickleball courts').isVisible() && await ana.getByText('Court 3, by the fence').isVisible(), 'the place and note show once in');
await see(ana, 'guest-in');
await ana.reload();
ok(await ana.getByText('Pickleball courts').waitFor().then(() => true), 'the page still works after a reload');

await ben.getByRole('button', { name: 'Take the spot' }).click();
await ben.getByRole('heading', { name: 'This game is full' }).waitFor();
ok(!/Pickleball courts|Court 3/.test(await ben.content()), 'a late tap does not learn the place');
await see(ben, 'guest-full');

await host.reload();
await game.getByText('Your game is full').waitFor();
ok(await game.getByText('Ana', { exact: true }).isVisible(), 'the host sees who is coming');
ok(await game.getByText('Send the game link').count() === 0, 'a full game stops offering the link');
ok(await game.getByRole('button', { name: 'Close the link' }).count() === 1, 'the host can close the link while the game is full');
ok(/still see the place/.test(await game.innerText()), 'and is told that people already in still see the place');
await see(host, 'host-full');

const sam = await phone();
await sam.goto(BASE);
await sam.getByRole('button', { name: 'Try the demo' }).click();
await sam.getByRole('button', { name: /^Sam / }).click();
await sam.getByRole('button', { name: 'This game is full' }).waitFor();
ok(await sam.getByRole('button', { name: 'This game is full' }).isDisabled(), "a friend in the gang can't join a full game");
ok(await sam.getByText('Ana', { exact: true }).count() === 0, 'a friend in the gang does not see the guest’s name');
await see(sam, 'friend-full');
await sam.goto(url);
await sam.getByRole('link', { name: 'Open it in Motion' }).waitFor();
await see(sam, 'friend-on-link');
await sam.getByRole('link', { name: 'Open it in Motion' }).click();
await sam.getByRole('button', { name: /coming|full/ }).waitFor();
ok(await sam.getByRole('button', { name: 'This game is full' }).isDisabled({ timeout: 3000 }).catch(() => false), "nor from the check-in's own page");
await see(sam, 'friend-shared-full');

await game.getByRole('button', { name: 'Remove Ana' }).click();
await game.getByText('1 spot open').waitFor();
await ana.reload();
await ana.getByRole('heading', { name: 'This spot isn’t yours any more' }).waitFor();
await see(ana, 'guest-removed');
await game.getByRole('button', { name: 'Close the link' }).click();
await game.getByText('Link closed').waitFor();
await ben.reload();
await ben.getByRole('heading', { name: 'Hana closed this link' }).waitFor();
await see(host, 'host-closed');

// A browser that keeps nothing, and a host who closes the link while the game is full.
const cy = await phone();
await cy.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('no storage', 'QuotaExceededError'); }; });
await game.getByRole('button', { name: '1 more' }).click();
await game.getByText('1 spot open').waitFor();
await cy.goto(url);
await cy.getByLabel('Your first name').fill('Cy');
await cy.getByRole('button', { name: 'Take the spot' }).click();
await cy.getByRole('heading', { name: /Hana expects you by/ }).waitFor();
ok(await cy.getByText('Keep this tab open').count() === 1, 'a browser that keeps nothing says to keep the tab open');
await see(cy, 'guest-in-no-storage');
await cy.reload();
await cy.getByRole('heading', { level: 1 }).waitFor();
ok(await cy.getByRole('heading', { name: /Hana expects you by/ }).count() === 1, 'and still has the spot after a reload');
await host.reload();
await game.getByText('Your game is full').waitFor();
await game.getByRole('button', { name: 'Close the link' }).click({ timeout: 5000 }).catch(() => {});
ok(await game.getByText('Link closed').waitFor({ timeout: 5000 }).then(() => true, () => false), 'closing a full game says it is closed');
if (await cy.getByRole('button', { name: 'I can’t make it' }).count()) await cy.getByRole('button', { name: 'I can’t make it' }).click();
await ben.reload();
await ben.getByRole('heading', { level: 1 }).waitFor();
ok(await ben.getByRole('heading', { name: 'Hana closed this link' }).count() === 1, 'and it stays closed when someone drops out');

await host.getByRole('button', { name: 'Stop sharing' }).click();
await game.waitFor({ state: 'detached' });
await ben.reload();
await ben.getByRole('heading', { name: 'This game is over' }).waitFor();
ok(!/Hana/.test(await ben.content()), 'an ended game says nothing about the host');
await ben.goto(`${BASE}/g/not-a-code`);
await ben.getByRole('heading', { name: 'This link isn’t right' }).waitFor();
await see(ben, 'bad-link');

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
