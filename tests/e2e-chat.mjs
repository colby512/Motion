// Group-chat sharing: generic chat text, details only behind an access-checked link.
import { createRequire } from 'node:module';
import { login, IDS, ok, done } from './lib.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const host = await login('host@motion.demo');
await host.from('check_ins').update({ ended_at: new Date().toISOString() }).eq('host_id', IDS.host).is('ended_at', null);
const SPOT = 'Test chat courts ' + Date.now() % 10000;
const { data: spot } = await host.from('spots').insert({ name: SPOT }).select('id').single();
const { data: ci } = await host.rpc('share_check_in', { p_spot_id: spot.id, p_circle_ids: [IDS.cSports], p_message: 'Need a fourth', p_minutes: 30 });
const browser = await chromium.launch({ proxy });
const as = async (name, path = '/') => {
  const p = await (await browser.newContext({ ...devices['iPhone 15'] })).newPage();
  await p.goto(BASE + path); await p.getByRole('button', { name: 'Try the demo' }).click();
  await p.getByRole('button', { name: new RegExp('^' + name + ' ') }).click();
  return p;
};
try {
  const h = await as('Hana'); await h.getByText('Happening now').waitFor();
  const card = h.locator('.card.mine');
  const wa = await card.getByRole('link', { name: 'WhatsApp' }).getAttribute('href');
  const sms = await card.getByRole('link', { name: 'Messages' }).getAttribute('href');
  ok(wa.startsWith('https://wa.me/?text=') && sms.startsWith('sms:&body='), 'check-in card opens WhatsApp and Messages with a prefilled message');
  const text = decodeURIComponent(wa.split('text=')[1]);
  ok(!text.includes(SPOT) && !text.includes('fourth') && text.includes('/c/' + ci), 'chat text is generic: no place or note, just the access-checked link');

  const s = await as('Sam', '/c/' + ci);
  await s.getByText('Shared from a group chat').waitFor();
  await s.getByText(SPOT).waitFor({ timeout: 10000 });
  ok(true, 'gang member opening the link sees where');
  await s.getByRole('button', { name: /I’m coming/ }).click(); await s.getByRole('button', { name: /You’re coming/ }).waitFor();
  ok(true, 'and can say they are coming from there');

  const o = await as('Oz', '/c/' + ci);
  await o.getByText('Nothing to show you here.').waitFor();
  ok(!(await o.content()).includes(SPOT), 'someone outside the gang opening the same link sees nothing');

  const signedOut = await (await browser.newContext({ ...devices['iPhone 15'] })).newPage();
  await signedOut.goto(BASE + '/c/' + ci); await signedOut.getByText('Sign in to see what a friend shared with you.').waitFor();
  ok(!(await signedOut.content()).includes(SPOT), 'signed out: asked to sign in, nothing revealed');

  await h.goto(BASE + '/'); await h.getByText('Happening now').waitFor(); await h.waitForFunction(() => !document.querySelector('.skeleton'));
  await h.getByRole('button', { name: /^Sports / }).click();
  const sheet = h.getByRole('dialog');
  await sheet.getByRole('button', { name: /Make a group chat link/ }).click();
  const gwa = await sheet.getByRole('link', { name: 'WhatsApp' }).getAttribute('href');
  ok(decodeURIComponent(gwa).includes('/join/'), 'gang sheet makes a group chat link and opens WhatsApp with it');
  ok(await sheet.getByText(/0 of 25 joined/).isVisible(), 'link shows how many have joined');
  ok(await h.evaluate(() => document.documentElement.scrollWidth) <= 393, 'fits a phone screen');
} finally {
  await host.from('check_ins').update({ ended_at: new Date().toISOString() }).eq('id', ci);
  await host.from('check_in_responses').delete().eq('check_in_id', ci);
  await host.from('circle_invites').delete().eq('circle_id', IDS.cSports).not('max_uses', 'is', null);
  await host.from('spots').delete().eq('id', spot.id);
  await browser.close();
}
done();
