import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, CHECK_IN_SELECT, DEMO_USERS, DEMO_PASSWORD, initials, firstName, fmtLeft } from './supabase';
import type { CheckIn, Circle, Spot } from './supabase';
import CheckInSheet from './CheckInSheet';

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <div className="app"><div className="skeleton" /></div>;
  return session ? <Home session={session} /> : <SignIn />;
}

function SignIn() {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const go = async (email: string) => {
    setBusy(email); setErr(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
    if (error) setErr(`Couldn't sign in: ${error.message}. Check your connection and try again.`);
    setBusy(null);
  };
  return (
    <main className="app signin">
      <h1>Motion</h1>
      <p className="lede">Already out? Tell the right friends where you are and why to come, for as long as you're there.</p>
      <div className="eyebrow">Sign in as a demo person</div>
      <p className="section-note">Synthetic accounts with fake data. Try the host, then a friend, then the outsider.</p>
      <div className="list">
        {DEMO_USERS.map(u => (
          <button key={u.email} className="row" onClick={() => go(u.email)} disabled={!!busy}>
            <span className="mono-badge" aria-hidden>{initials(u.name)}</span>
            <span className="row-main">
              <span className="row-title">{u.name}</span>
              <span className="row-sub" style={{ display: 'block' }}>{u.role}</span>
            </span>
            <span className="row-chev">{busy === u.email ? 'Signing in…' : 'Sign in'}</span>
          </button>
        ))}
      </div>
      {err && <div className="error" role="alert">{err}</div>}
      <p className="foot-note">No location permission. No public links. Check-ins disappear when time runs out.</p>
    </main>
  );
}

function Home({ session }: { session: Session }) {
  const me = session.user.id;
  const now = useNow();
  const [name, setName] = useState<string>('');
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [circles, setCircles] = useState<Circle[] | null>(null);
  const [feed, setFeed] = useState<CheckIn[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sheetSpot, setSheetSpot] = useState<string | null | false>(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [newSpot, setNewSpot] = useState('');

  const load = useCallback(async () => {
    const nowIso = new Date().toISOString();
    const [p, s, c, f] = await Promise.all([
      supabase.from('profiles').select('display_name').eq('id', me).maybeSingle(),
      supabase.from('spots').select('id, name').eq('owner_id', me).order('created_at'),
      supabase.from('circles').select('id, name, members:circle_members(user_id, profile:profiles(display_name))').eq('owner_id', me).order('created_at'),
      supabase.from('check_ins').select(CHECK_IN_SELECT).is('ended_at', null).gt('ends_at', nowIso).order('ends_at'),
    ]);
    const firstErr = p.error || s.error || c.error || f.error;
    if (firstErr) { setErr(`Couldn't refresh: ${firstErr.message}. Pull to retry or check your connection.`); return; }
    setErr(null);
    setName(p.data?.display_name ?? '');
    setSpots(s.data as Spot[]);
    setCircles(c.data as unknown as Circle[]);
    setFeed(f.data as unknown as CheckIn[]);
  }, [me]);

  // Refresh on open, every 15s, and when the app returns to the foreground. RLS decides what comes back.
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  const live = useMemo(() => (feed ?? []).filter(c => new Date(c.ends_at).getTime() > now && !c.ended_at), [feed, now]);
  const mine = live.filter(c => c.host_id === me);
  const friends = live.filter(c => c.host_id !== me);

  const stop = async (id: string) => {
    setBusy(id);
    const { error } = await supabase.from('check_ins').update({ ended_at: new Date().toISOString() }).eq('id', id);
    if (error) setErr(`Couldn't stop sharing: ${error.message}`);
    await load(); setBusy(null);
  };
  const toggleComing = async (c: CheckIn) => {
    setBusy(c.id);
    const coming = c.responses.some(r => r.user_id === me);
    const { error } = coming
      ? await supabase.from('check_in_responses').delete().eq('check_in_id', c.id).eq('user_id', me)
      : await supabase.from('check_in_responses').insert({ check_in_id: c.id });
    if (error) setErr(`Couldn't update: ${error.message}`);
    await load(); setBusy(null);
  };
  const addSpot = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = newSpot.trim(); if (!n) return;
    const { error } = await supabase.from('spots').insert({ name: n });
    if (error) setErr(`Couldn't save spot: ${error.message}`); else setNewSpot('');
    load();
  };

  const loading = feed === null && !err;

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <div className="brand">Motion<span className="demo-badge">Demo data</span></div>
          <div className="whoami">Signed in as {name || '…'}</div>
        </div>
        <button className="btn quiet" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </header>

      {err && <div className="error" role="alert">{err} <button className="btn quiet" onClick={load}>Retry</button></div>}

      <a className="btn quiet" href="/events">Planned hangs</a>

      <h2 className="eyebrow">Happening now</h2>
      {loading && <><div className="skeleton" /><div className="skeleton" /></>}
      {!loading && live.length === 0 && (
        <div className="empty">Nobody you know is out right now. When a friend shares a spot with one of your circles, it shows up here until their time runs out.</div>
      )}
      {mine.map(c => <MyCard key={c.id} c={c} now={now} busy={busy === c.id} onStop={() => stop(c.id)} circles={circles ?? []} />)}
      {friends.map(c => <FriendCard key={c.id} c={c} me={me} now={now} busy={busy === c.id} onToggle={() => toggleComing(c)} />)}

      <h2 className="eyebrow">Your spots</h2>
      {spots === null ? <div className="skeleton" /> : (
        <div className="list">
          {spots.length === 0 && <div className="row" style={{ cursor: 'default' }}><span className="section-note" style={{ margin: 0 }}>Save the places you actually go. Only you see this list.</span></div>}
          {spots.map(s => (
            <button key={s.id} className="row" onClick={() => setSheetSpot(s.id)}>
              <span className="mono-badge" aria-hidden>{initials(s.name)}</span>
              <span className="row-main"><span className="row-title">{s.name}</span></span>
              <span className="row-chev">Check in</span>
            </button>
          ))}
          <form className="inline-form" onSubmit={addSpot}>
            <input className="input" placeholder="Add a spot, e.g. Corner Café" value={newSpot} onChange={e => setNewSpot(e.target.value)} maxLength={80} aria-label="New spot name" />
            <button className="btn secondary" disabled={!newSpot.trim()}>Add</button>
          </form>
        </div>
      )}

      <h2 className="eyebrow">Your circles</h2>
      {circles === null ? <div className="skeleton" /> : circles.length === 0 ? (
        <div className="empty">You don't have circles yet. You can still see check-ins from friends who added you to theirs.</div>
      ) : (
        <div className="list">
          {circles.map(c => (
            <div key={c.id} className="row" style={{ cursor: 'default' }}>
              <span className="mono-badge" aria-hidden>{initials(c.name)}</span>
              <span className="row-main">
                <span className="row-title">{c.name}</span>
                <span className="row-sub" style={{ display: 'block' }}>
                  {c.members.length ? c.members.map(m => firstName(m.profile?.display_name)).join(', ') : 'No members yet'}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="dock"><div className="dock-inner">
        <button className="btn primary big block" onClick={() => setSheetSpot(null)} disabled={!spots}>Check in</button>
      </div></div>

      {sheetSpot !== false && spots && circles && (
        <CheckInSheet spots={spots} circles={circles} initialSpot={sheetSpot} myName={name}
          onClose={() => setSheetSpot(false)} onShared={() => { setSheetSpot(false); load(); }} />
      )}
    </main>
  );
}

function MyCard({ c, now, busy, onStop, circles }: { c: CheckIn; now: number; busy: boolean; onStop: () => void; circles: Circle[] }) {
  const left = new Date(c.ends_at).getTime() - now;
  const aud = c.audiences.map(a => a.circle).filter(Boolean) as { id: string; name: string }[];
  const people = new Set(aud.flatMap(a => circles.find(x => x.id === a.id)?.members.map(m => m.user_id) ?? []));
  return (
    <article className="card mine" aria-label={`Your check-in at ${c.spot?.name}`}>
      <div className="card-head">
        <div>
          <span className="pill live">Sharing</span>
          <div className="card-title" style={{ marginTop: 6 }}>{c.spot?.name}</div>
          <div className="card-sub">Visible to {aud.map(a => a.name).join(' + ') || 'only you'} · {people.size} {people.size === 1 ? 'person' : 'people'}</div>
        </div>
        <div className="countdown" aria-live="off">{fmtLeft(left)}<small>left</small></div>
      </div>
      <div className="card-why">{c.message}</div>
      {c.invite_note && <div className="card-note">{c.invite_note}</div>}
      <div className="card-meta">
        {c.responses.length ? `Coming: ${c.responses.map(r => firstName(r.who?.display_name)).join(', ')}` : 'No one has said they’re coming yet'}
      </div>
      <div className="card-actions">
        <button className="btn danger block" onClick={onStop} disabled={busy}>{busy ? 'Stopping…' : 'Stop sharing'}</button>
      </div>
    </article>
  );
}

function FriendCard({ c, me, now, busy, onToggle }: { c: CheckIn; me: string; now: number; busy: boolean; onToggle: () => void }) {
  const left = new Date(c.ends_at).getTime() - now;
  const coming = c.responses.some(r => r.user_id === me);
  const others = c.responses.filter(r => r.user_id !== me);
  return (
    <article className="card" aria-label={`${firstName(c.host?.display_name)} at ${c.spot?.name}`}>
      <div className="card-head">
        <div>
          <div className="card-sub">{firstName(c.host?.display_name)} is at</div>
          <div className="card-title">{c.spot?.name}</div>
        </div>
        <div className="countdown">{fmtLeft(left)}<small>left</small></div>
      </div>
      <div className="card-why">{c.message}</div>
      {c.invite_note && <div className="card-note">{c.invite_note}</div>}
      {others.length > 0 && <div className="card-meta">Also coming: {others.map(r => firstName(r.who?.display_name)).join(', ')}</div>}
      <div className="card-actions">
        <button className={`btn block ${coming ? 'on' : 'secondary'}`} onClick={onToggle} disabled={busy} aria-pressed={coming}>
          {coming ? 'You’re coming · Undo' : 'I’m coming'}
        </button>
      </div>
    </article>
  );
}
