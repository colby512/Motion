// Concierge: "free at 6, want something new" -> a few real options you are allowed to see.
// Rule-based, not an LLM. It only reads rows RLS already lets you read (planned hangs and
// live check-ins shared with you). It never invents a price, deal or RSVP, and never shares
// anything about you.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { supabase, CHECK_IN_SELECT, firstName, fmtLeft } from './supabase';
import type { CheckIn } from './supabase';
import { Icon } from './ui';

type Hang = {
  id: string; host_id: string; circle_id: string; title: string; place_name: string; starts_at: string;
  audience: 'friends' | 'fof' | 'public'; rsvp_limit: number | null;
  circle: { name: string } | null; host: { display_name: string } | null;
};
export type Option = { key: string; title: string; where: string; when: string; source: string; price: string; who: string; isNew: boolean; at: number };

// "free at 6", "after 7pm", "at 18:30", "now", "tonight". Returns the start of the window.
export function parseWhen(text: string, now = new Date()): { from: Date; label: string } {
  const t = text.toLowerCase();
  if (/\bnow\b|right now/.test(t)) return { from: now, label: 'now' };
  const m = t.match(/\b(?:at|after|from|around|by)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  if (m) {
    let h = Number(m[1]); const min = Number(m[2] ?? 0); const ap = m[3];
    if (h <= 23 && min < 60) {
      if (ap === 'pm' && h < 12) h += 12;
      if (ap === 'am' && h === 12) h = 0;
      if (!ap && h >= 1 && h <= 11) h += 12; // "free at 6" means the evening
      const from = new Date(now); from.setHours(h, min, 0, 0);
      if (from.getTime() < now.getTime() - 30 * 60000) from.setDate(from.getDate() + 1);
      return { from, label: from.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) };
    }
  }
  if (/tonight|evening/.test(t)) { const from = new Date(now); from.setHours(Math.max(now.getHours(), 18), 0, 0, 0); return { from, label: 'tonight' }; }
  return { from: now, label: 'now' };
}

const WINDOW_MS = 3 * 3600000;
const AUDIENCE = { friends: 'Shared with', fof: 'Friends of', public: 'Public, posted for' } as const;

export function rank(hangs: Hang[], live: CheckIn[], myGangs: Set<string>, me: string, from: Date, wantNew: boolean, now = Date.now()): Option[] {
  const start = from.getTime(), end = start + WINDOW_MS;
  const opts: Option[] = [];
  for (const h of hangs) {
    const at = new Date(h.starts_at).getTime();
    if (at < start - 30 * 60000 || at > end || h.host_id === me) continue;
    const isNew = !myGangs.has(h.circle_id);
    opts.push({
      key: 'e' + h.id, title: h.title, where: h.place_name, at, isNew,
      when: new Date(h.starts_at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }),
      source: h.host?.display_name ? `${firstName(h.host.display_name)}'s planned hang` : 'A planned hang by someone outside your gangs',
      price: 'Not listed by the host',
      who: `${h.circle?.name ? `${AUDIENCE[h.audience]} ${h.circle.name}` : h.audience === 'public' ? 'Public, open to anyone signed in' : 'Friends of a gang near yours'}${h.rsvp_limit ? ` · RSVP limit ${h.rsvp_limit}` : ''}`,
    });
  }
  if (start <= now + 15 * 60000) {
    for (const c of live) {
      if (c.host_id === me) continue;
      const left = new Date(c.ends_at).getTime() - now;
      if (left <= 0) continue;
      opts.push({
        key: 'c' + c.id, title: c.message, where: c.spot?.name ?? 'A saved spot', at: now, isNew: false,
        when: `Now · ${fmtLeft(left)} left`,
        source: `${firstName(c.host?.display_name)}'s check-in`,
        price: 'Not listed by the host',
        who: `Shared with ${c.audiences.map(a => a.circle?.name).filter(Boolean).join(' + ') || 'your gang'}`,
      });
    }
  }
  return opts.sort((a, b) => (wantNew ? Number(b.isNew) - Number(a.isNew) : 0) || a.at - b.at).slice(0, 3);
}

export default function Concierge({ me }: { me: string }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ label: string; options: Option[] } | null>(null);
  useEffect(() => setRes(null), [me]);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true); setErr(null);
    const { from, label } = parseWhen(q);
    const [hangs, live, mine, owned] = await Promise.all([
      supabase.from('events').select('id, host_id, circle_id, title, place_name, starts_at, audience, rsvp_limit, circle:circles(name), host:profiles!events_host_id_fkey(display_name)')
        .gte('starts_at', new Date(from.getTime() - 30 * 60000).toISOString()).lte('starts_at', new Date(from.getTime() + WINDOW_MS).toISOString()).order('starts_at').limit(50),
      supabase.from('check_ins').select(CHECK_IN_SELECT).is('ended_at', null).gt('ends_at', new Date().toISOString()),
      supabase.from('circle_members').select('circle_id').eq('user_id', me),
      supabase.from('circles').select('id').eq('owner_id', me),
    ]);
    setBusy(false);
    const error = hangs.error || live.error || mine.error || owned.error;
    if (error) { setErr(`Couldn't search: ${error.message}`); return; }
    const myGangs = new Set([...(mine.data ?? []).map(r => r.circle_id), ...(owned.data ?? []).map(r => r.id)]);
    const wantNew = /new|different|never|haven/.test(q.toLowerCase());
    setRes({ label, options: rank(hangs.data as unknown as Hang[], live.data as unknown as CheckIn[], myGangs, me, from, wantNew) });
  };

  return (
    <section aria-labelledby="concierge-title">
      <h2 className="eyebrow" id="concierge-title">Concierge</h2>
      <p className="section-note">Ask when you're free. It suggests only real hangs and check-ins already shared with you, and never shares anything about you.</p>
      <form className="inline-form" onSubmit={ask} style={{ margin: 0 }}>
        <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Free at 6, want something new" aria-label="When are you free?" maxLength={120} />
        <button className="btn secondary" disabled={busy || !q.trim()}>{busy ? 'Looking…' : 'Ask'}</button>
      </form>
      {busy && <div className="skeleton" role="status" aria-label="Looking for options" />}
      {err && <div className="error" role="alert">{err}</div>}
      {res && !busy && (res.options.length === 0
        ? <div className="empty">Nothing real matches {res.label} yet. Plan a hang or check in, and your gangs will see it.</div>
        : <div className="list concierge-list">
            {res.options.map(o => (
              <div key={o.key} className="row" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                <span className="landing-icon"><Icon name={o.key.startsWith('c') ? 'bolt' : 'clock'} size={18} /></span>
                <span className="row-main">
                  <span className="row-title">{o.title}{o.isNew && <span className="pill" style={{ marginLeft: 6, background: 'var(--accent-soft)', color: 'var(--accent)' }}>New to you</span>}</span>
                  <span className="row-sub concierge-meta">{o.where} · {o.when}</span>
                  <span className="row-sub concierge-meta">Source: {o.source} · Price: {o.price}</span>
                  <span className="row-sub concierge-meta">Who can come: {o.who}</span>
                </span>
              </div>
            ))}
          </div>)}
    </section>
  );
}
