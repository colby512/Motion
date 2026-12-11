// Concierge suggests only real, visible options, with source/time/price/eligibility.
import { createRequire } from 'node:module';
import { login, IDS, ok, done } from './lib.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const host = await login('host@motion.demo');
await host.from('events').delete().like('title', 'Test concierge%');
const soon = new Date(Date.now() + 3600000).toISOString();
const base = { place_name: 'Demo hall', starts_at: soon, circle_id: IDS.cGames };
const { data: pub } = await host.from('events').insert({ ...base, title: 'Test concierge open board games', audience: 'public' }).select('id').single();
const { data: priv } = await host.from('events').insert({ ...base, title: 'Test concierge friends-only', audience: 'friends' }).select('id').single();
const browser = await chromium.launch({ proxy });
try {
  const p = await (await browser.newContext({ ...devices['iPhone 15'] })).newPage();
  await p.goto(BASE); await p.getByRole('button', { name: 'Try the demo' }).click();
  await p.getByRole('button', { name: /^Oz / }).click(); await p.getByText('Happening now').waitFor();
  await p.getByLabel('When are you free?').fill('Free now, want something new');
  await p.getByRole('button', { name: 'Ask', exact: true }).click();
  await p.getByText('Test concierge open board games').waitFor({ timeout: 15000 });
  ok(true, 'outsider gets the real public hang');
  const text = await p.locator('.concierge-list').innerText();
  ok(/Source: A planned hang by someone outside your gangs/.test(text) && /Price: Not listed by the host/.test(text) && /Who can come: Public/.test(text), 'option shows source, price and eligibility, without naming a host Oz cannot see or inventing a price');
  ok(/New to you/.test(text), 'something new is flagged');
  ok(!text.includes('friends-only'), 'friends-only hang is never suggested to an outsider');
  ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 393, 'fits a phone screen');
} finally {
  await host.from('events').delete().in('id', [pub?.id, priv?.id].filter(Boolean));
  await browser.close();
}
done();
