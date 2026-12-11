// Records a ~30s single-window demo: host shares → friend joins → outsider sees nothing → host stops.
// Usage: BASE_URL=http://localhost:4173 node tests/demo.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:4173';
const OUT = new URL('../artifacts/demo/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy, slowMo: 120 });
const ctx = await browser.newContext({ ...devices['iPhone 15'], recordVideo: { dir: OUT, size: { width: 393, height: 852 } } });
const p = await ctx.newPage();

const caption = (text) => p.evaluate((t) => {
  let el = document.getElementById('demo-cap');
  if (!el) {
    el = document.createElement('div'); el.id = 'demo-cap';
    el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99;padding:10px 16px;background:#12151B;color:#fff;font:600 14px -apple-system,system-ui;text-align:center';
    document.body.appendChild(el);
  }
  el.textContent = t;
}, text);
const as = async (name, text) => {
  await p.goto(BASE);
  await p.getByRole('button', { name: 'Try the demo' }).click();
  await p.getByRole('button', { name: new RegExp('^' + name + ' ') }).click();
  await p.getByText('Happening now').waitFor(); await p.waitForTimeout(700); await caption(text);
};
const out = async () => { await p.getByRole('button', { name: 'Sign out' }).click(); await p.waitForTimeout(300); };
const pause = (ms) => p.waitForTimeout(ms);

await p.goto(BASE);
// clean slate
await p.getByRole('button', { name: 'Try the demo' }).click();
await p.getByRole('button', { name: /^Hana / }).click(); await p.getByText('Happening now').waitFor(); await pause(800);
while (await p.getByRole('button', { name: 'Stop sharing' }).count()) { await p.getByRole('button', { name: 'Stop sharing' }).first().click(); await pause(700); }
await caption('Hana is at the pickleball courts');
await pause(1200);
await p.getByRole('button', { name: 'Check in', exact: true }).click(); await pause(500);
await p.getByRole('radio', { name: /Pickleball/ }).click(); await p.getByRole('button', { name: 'Next' }).click(); await pause(600);
await caption('Nothing preselected: she picks Sports');
await p.getByRole('checkbox', { name: /Sports/ }).click(); await pause(500); await p.getByRole('button', { name: 'Next' }).click();
await p.getByRole('button', { name: 'Need a fourth' }).click(); await p.getByLabel('Invite note (optional)').fill('Bring a paddle if you have one'); await pause(400);
await p.getByRole('button', { name: 'Next' }).click(); await caption('45 min by default'); await pause(900);
await p.getByRole('button', { name: 'Next' }).click(); await caption('Preview: exactly who can see it'); await pause(1800);
await p.getByRole('button', { name: /Share with/ }).click(); await p.getByText('Sharing', { exact: true }).waitFor();
await caption('Live, with a countdown'); await pause(1500); await out();

await as('Sam', 'Sam (Sports circle) sees the spot, time left and why');
await pause(1500);
await p.getByRole('button', { name: 'I’m coming' }).click(); await pause(1200); await out();

await as('Gia', 'Gia (Game Night only) sees nothing from Sports'); await pause(1700); await out();
await as('Oz', 'Oz (not in a circle) sees nothing'); await pause(1700); await out();

await as('Hana', 'Hana sees who is coming'); await pause(1700);
await p.getByRole('button', { name: 'Stop sharing' }).click(); await caption('Stop sharing: gone for everyone'); await pause(1500);

await ctx.close(); await browser.close();
const vid = readdirSync(OUT).filter(f => f.endsWith('.webm')).map(f => OUT + f)[0];
renameSync(vid, OUT + 'motion-demo.webm');
console.log(OUT + 'motion-demo.webm');
