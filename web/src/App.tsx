import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, CHECK_IN_SELECT, DEMO_USERS, DEMO_PASSWORD, firstName, fmtLeft } from './supabase';
import type { CheckIn, Circle, Spot } from './supabase';
import CheckInSheet from './CheckInSheet';
import CircleSheet from './CircleSheet';
import JoinScreen from './JoinScreen';
import { Avatar, Icon, Ring, Toast } from './ui';
import Concierge from './Concierge';
import SharedCheckIn from './SharedCheckIn';
import { ShareToChat, checkInLink } from './chat';
import HostGame from './games/HostGame';
import { isOpen, loadGames, spotsLeft, spotsText } from './games/games';
import type { Game, Games } from './games/games';

type Joined = { id: string; name: string; owner: { display_name: string } | null };

const JOIN_KEY = 'motion.pendingInvite';
const SHARED_KEY = 'motion.pendingCheckIn';
function readSharedCheckIn() {
  const m = window.location.pathname.match(/^\/c\/([0-9a-f-]{36})$/i);
  if (m) { sessionStorage.setItem(SHARED_KEY, m[1]); window.history.replaceState(null, '', '/'); }
  return sessionStorage.getItem(SHARED_KEY);
}
function readJoinCode() {
  const m = window.location.pathname.match(/^\/join\/([^/]+)/);
  if (m) {
    sessionStorage.setItem(JOIN_KEY, decodeURIComponent(m[1]));
    window.history.replaceState(null, '', '/' + window.location.search + window.location.hash);
  }
  return sessionStorage.getItem(JOIN_KEY);
}

const projectUrl = import.meta.env.VITE_SUPABASE_URL;
const isDemoProject = !projectUrl || new URL(projectUrl).hostname === 'bwnorshaofnvijeqqqcb.supabase.co';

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
  const [joinCode, setJoinCode] = useState<string | null>(() => readJoinCode());
  const [sharedId, setSharedId] = useState<string | null>(() => readSharedCheckIn());
  if (session === undefined) return <main className="app signin"><div className="skeleton" role="status" aria-label="Loading sign-in" /></main>;
  if (!session) return <SignIn joinCode={joinCode} sharedId={sharedId} />;
  if (!isDemoProject && session.user.user_metadata.motion_onboarding_complete !== true) {
    return <Onboarding key={session.user.id} user={session.user} />;
  }
  if (sharedId && !joinCode) return <SharedCheckIn id={sharedId} me={session.user.id} onDone={() => { sessionStorage.removeItem(SHARED_KEY); setSharedId(null); }} />;
  if (joinCode) return <JoinScreen code={joinCode} onDone={() => { sessionStorage.removeItem(JOIN_KEY); setJoinCode(null); }} />;
  return <Home key={session.user.id} session={session} />;
}

function SignIn({ joinCode, sharedId = null }: { joinCode: string | null; sharedId?: string | null }) {
  const shared = !!sharedId;
  const [email, setEmail] = useState('');
  const [showDemo, setShowDemo] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(() => {
    const callback = new URL(window.location.href);
    const hash = new URLSearchParams(callback.hash.slice(1));
    return callback.searchParams.has('error') || hash.has('error')
      ? 'Sign-in didn’t finish. Request a new email link or try Apple again.'
      : null;
  });
  const redirectTo = () => new URL(joinCode ? `/join/${encodeURIComponent(joinCode)}` : sharedId ? `/c/${sharedId}` : '/', window.location.origin).href;
  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('email'); setErr(null); setSent(false);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: redirectTo() },
    });
    if (error) setErr(`Couldn't send a sign-in link: ${error.message}`);
    else setSent(true);
    setBusy(null);
  };
  const signInWithApple = async () => {
    setBusy('apple'); setErr(null);
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'apple', options: { redirectTo: redirectTo() } });
    if (error) {
      setErr(`Couldn't start Apple sign-in: ${error.message}`);
      setBusy(null);
    }
  };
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
      {joinCode && <div className="card"><div className="card-why"><Icon name="link" /> Sign in to see your gang invite.</div></div>}
      {shared && !joinCode && <div className="card"><div className="card-why"><Icon name="link" /> Sign in to see what a friend shared with you.</div></div>}
      {isDemoProject ? <>
        <button className="btn primary block" onClick={() => setShowDemo(!showDemo)} aria-expanded={showDemo} disabled={!!busy}>Try the demo</button>
        {showDemo && <>
          <h2 className="eyebrow">Sign in as a demo person</h2>
          <p className="section-note">Synthetic accounts with fake data. Try the host, then a friend, then the outsider.</p>
          <div className="list">
            {DEMO_USERS.map(u => (
              <button key={u.email} className="row" onClick={() => go(u.email)} disabled={!!busy}>
                <Avatar name={u.name} />
                <span className="row-main">
                  <span className="row-title">{u.name}</span>
                  <span className="row-sub" style={{ display: 'block' }}>{u.role}</span>
                </span>
                <span className="row-chev">{busy === u.email ? 'Signing in…' : 'Sign in'}</span>
              </button>
            ))}
          </div>
        </>}
      </> : <>
        <form className="field" onSubmit={sendLink}>
          <label className="field">
            <span className="field-label">Email address</span>
            <input className="input" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} disabled={!!busy} />
          </label>
          <button className="btn primary block" disabled={!!busy || !email.trim()}>{busy === 'email' ? 'Sending…' : 'Send me a sign-in link'}</button>
        </form>
        <button className="btn secondary block" onClick={signInWithApple} disabled={!!busy}>{busy === 'apple' ? 'Opening Apple…' : 'Sign in with Apple'}</button>
        {sent && <p className="foot-note" role="status"><Icon name="check" /> Check your email for a sign-in link. Open it in this browser to continue.</p>}
      </>}
      {err && <div className="error" role="alert">{err}</div>}
      <p className="foot-note">No location permission. Only the gangs you pick see where you are, unless you send a game link. Check-ins disappear when time runs out.</p>
    </main>
  );
}

const onboardingFields = [
  { label: 'Your name', maxLength: 60, autoComplete: 'name', title: 'What should friends call you?' },
  { label: 'Spot name', maxLength: 80, autoComplete: 'off', title: 'Save your first spot' },
  { label: 'Gang name', maxLength: 60, autoComplete: 'off', title: 'Create your first gang' },
];

function Onboarding({ user }: { user: User }) {
  const userId = user.id;
  const metadataName = user.user_metadata.display_name;
  const defaultName = (typeof metadataName === 'string' && metadataName ? metadataName : user.email?.split('@')[0])?.trim();
  const nameConfirmed = user.user_metadata.motion_onboarding_name_confirmed === true;
  const [step, setStep] = useState<number | null>(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const loadRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++loadRequest.current;
    setErr(null);
    const [profile, spots, circles] = await Promise.all([
      supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle(),
      supabase.from('spots').select('id').eq('owner_id', userId).limit(1),
      supabase.from('circles').select('id').eq('owner_id', userId).limit(1),
    ]);
    if (request !== loadRequest.current) return;
    const error = profile.error || spots.error || circles.error;
    if (error) { setErr(`Couldn't load your setup: ${error.message}`); return; }
    const displayName = profile.data?.display_name;
    const hasName = !!displayName?.trim() && (nameConfirmed || displayName.trim() !== defaultName);
    const nextStep = spots.data?.length ? (circles.data?.length ? 3 : 2) : hasName ? 1 : 0;
    if (nextStep === 0) setValue(displayName ?? '');
    setStep(nextStep);
  }, [defaultName, nameConfirmed, userId]);
  useEffect(() => { load(); }, [load]);

  const finish = async () => {
    const { error } = await supabase.auth.updateUser({ data: { motion_onboarding_complete: true } });
    if (error) setErr(`Couldn't finish setup: ${error.message}`);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === null || busy) return;
    const name = value.trim();
    if (step < 3 && !name) return;
    setBusy(true); setErr(null);
    if (step === 3) {
      await finish();
    } else {
      const { error } = step === 0
        ? await supabase.from('profiles').upsert({ id: userId, display_name: name })
        : await supabase.from(step === 1 ? 'spots' : 'circles').insert({ owner_id: userId, name });
      const saveError = step === 0 && !error
        ? (await supabase.auth.updateUser({ data: { motion_onboarding_name_confirmed: true } })).error
        : error;
      if (saveError) {
        setErr(`Couldn't save: ${saveError.message}`);
      } else {
        loadRequest.current++;
        setValue('');
        setStep(step + 1);
        if (step === 2) await finish();
      }
    }
    setBusy(false);
  };
  const field = step === null ? null : onboardingFields[step];
  return (
    <main className="app signin">
      <h1>Set up Motion</h1>
      {step === null ? (
        err ? <button className="btn secondary" onClick={load}>Retry</button> : <div className="skeleton" role="status" aria-label="Loading setup" />
      ) : (
        <form className="field" onSubmit={save}>
          {field && <>
            <p className="eyebrow">Step {step + 1} of 3</p>
            <h2 className="card-title">{field.title}</h2>
            {step === 1 && <p className="section-note">Just a place name. No location needed.</p>}
            {step === 2 && <p className="section-note">Your gang starts empty. Nothing is shared automatically.</p>}
            <label className="field">
              <span className="field-label">{field.label}</span>
              <input key={step} className="input" required maxLength={field.maxLength} autoComplete={field.autoComplete} value={value} onChange={e => setValue(e.target.value)} disabled={busy} />
            </label>
          </>}
          <button className="btn primary block" disabled={busy || (!!field && !value.trim())}>
            {busy ? 'Saving…' : step < 2 ? 'Continue' : 'Finish setup'}
          </button>
        </form>
      )}
      {err && <div className="error" role="alert">{err}</div>}
      <button className="btn quiet" disabled={busy} onClick={() => supabase.auth.signOut()}><Icon name="logout" /> Sign out</button>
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
  const [newCircle, setNewCircle] = useState('');
  const [joined, setJoined] = useState<Joined[] | null>(null);
  const [usual, setUsual] = useState<Record<string, string[]>>({});
  const [games, setGames] = useState<Games | null>(null);
  const [openCircle, setOpenCircle] = useState<string | null>(null);

  const load = useCallback(async () => {
    const nowIso = new Date().toISOString();
    const [p, s, c, f, j, u, g] = await Promise.all([
      supabase.from('profiles').select('display_name').eq('id', me).maybeSingle(),
      supabase.from('spots').select('id, name').eq('owner_id', me).order('created_at'),
      supabase.from('circles').select('id, name, members:circle_members(user_id, role, added_at, profile:profiles(display_name))').eq('owner_id', me).order('created_at'),
      supabase.from('check_ins').select(CHECK_IN_SELECT).is('ended_at', null).gt('ends_at', nowIso).order('ends_at'),
      supabase.from('circle_members').select('circle:circles(id, name, owner:profiles!circles_owner_id_fkey(display_name))').eq('user_id', me),
      supabase.from('spot_usual_circles').select('spot_id, circle_id'),
      loadGames(),
    ]);
    const firstErr = p.error || s.error || c.error || f.error || j.error || u.error;
    if (firstErr) { setErr(`Couldn't refresh: ${firstErr.message}. Pull to retry or check your connection.`); return; }
    setErr(null);
    setName(p.data?.display_name ?? '');
    setSpots(s.data as Spot[]);
    setCircles(c.data as unknown as Circle[]);
    setFeed(f.data as unknown as CheckIn[]);
    setJoined((j.data as unknown as { circle: Joined | null }[]).map(x => x.circle).filter(Boolean) as Joined[]);
    const byspot: Record<string, string[]> = {};
    (u.data ?? []).forEach(r => { (byspot[r.spot_id] ??= []).push(r.circle_id); });
    setUsual(byspot);
    setGames(g);
  }, [me]);

  // Refresh on open, every 15s, and when the app returns to the foreground. RLS decides what comes back.
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  // Realtime: empty "changed" pings on private topics (authorized by RLS on realtime.messages).
  // Every ping just triggers a re-read, so what each person sees is still decided by RLS.
  const [liveOn, setLiveOn] = useState(false);
  const topics = useMemo(() => {
    const ids = [...(circles ?? []).map(c => c.id), ...(joined ?? []).map(c => c.id)];
    return ['user:' + me, ...[...new Set(ids)].sort().map(id => 'circle:' + id)].join(',');
  }, [circles, joined, me]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ping = () => { clearTimeout(timer); timer = setTimeout(load, 150); };
    const names = topics.split(',');
    const status: Record<string, string> = {};
    let chans: ReturnType<typeof supabase.channel>[] = [];
    let cancelled = false;
    (async () => {
      await supabase.realtime.setAuth(session.access_token);
      if (cancelled) return;
      chans = names.map(t => supabase.channel(t, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, ping)
        .subscribe(st => { status[t] = st; setLiveOn(names.every(n => status[n] === 'SUBSCRIBED')); }));
    })();
    return () => { cancelled = true; clearTimeout(timer); chans.forEach(c => supabase.removeChannel(c)); setLiveOn(false); };
  }, [topics, load, session.access_token]);

  // Re-read when the next visible check-in expires, so it drops off without waiting for the poll.
  useEffect(() => {
    const next = (feed ?? []).map(c => new Date(c.ends_at).getTime()).filter(t => t > Date.now()).sort((a, b) => a - b)[0];
    if (!next) return;
    const t = setTimeout(load, Math.min(next - Date.now() + 500, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [feed, load]);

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

  const addCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = newCircle.trim(); if (!n) return;
    const { data, error } = await supabase.from('circles').insert({ name: n }).select('id').single();
    if (error) setErr(`Couldn't create gang: ${error.message}`);
    else { setNewCircle(''); await load(); setOpenCircle(data.id); }
  };
  const leave = async (c: Joined) => {
    setBusy(c.id);
    const { error } = await supabase.from('circle_members').delete().eq('circle_id', c.id).eq('user_id', me);
    if (error) setErr(`Couldn't leave: ${error.message}`);
    await load(); setBusy(null);
  };

  const loading = feed === null && !err;
  const [toast, setToast] = useState<string | null>(null);
  const flash = (t: string) => { setToast(t); window.setTimeout(() => setToast(null), 2600); };

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <div className="brand">Motion{isDemoProject && <span className="demo-badge">Demo data</span>}{liveOn && <span className="pill live" style={{ marginLeft: 8, verticalAlign: 'middle' }} title="Updates arrive instantly">Live</span>}</div>
          <div className="whoami">Signed in as {name || '…'}</div>
        </div>
        <button className="btn quiet" onClick={() => supabase.auth.signOut()}><Icon name="logout" /> Sign out</button>
      </header>

      {err && <div className="error" role="alert">{err} <button className="btn quiet" onClick={load}>Retry</button></div>}

      <nav className="quick-links"><a className="btn secondary" href="/events"><Icon name="clock" /> Planned hangs</a><a className="btn secondary" href="/discover"><Icon name="bolt" /> Discover</a></nav>

      <h2 className="eyebrow">Happening now</h2>
      {loading && <><div className="skeleton" /><div className="skeleton" /></>}
      {!loading && live.length === 0 && (
        <div className="empty hero-empty"><Icon name="users" size={22} /><span>Nobody you know is out right now. When a friend shares a spot with one of your gangs, it shows up here until their time runs out.</span></div>
      )}
      {mine.map(c => <MyCard key={c.id} c={c} now={now} busy={busy === c.id} onStop={() => stop(c.id)} circles={circles ?? []} games={games} onChanged={load} />)}
      {friends.map(c => <FriendCard key={c.id} c={c} me={me} now={now} busy={busy === c.id} onToggle={() => toggleComing(c)} game={games?.[c.id]} />)}

      <Concierge me={me} />

      <h2 className="eyebrow">Your spots</h2>
      {spots === null ? <div className="skeleton" /> : (
        <div className="list">
          {spots.length === 0 && <div className="row" style={{ cursor: 'default' }}><span className="section-note" style={{ margin: 0 }}>Save the places you actually go. Only you see this list.</span></div>}
          {spots.map(s => (
            <button key={s.id} className="row" onClick={() => setSheetSpot(s.id)}>
              <Avatar name={s.name} square />
              <span className="row-main"><span className="row-title">{s.name}</span></span>
              <span className="row-chev">Check in <Icon name="chevron" size={16} /></span>
            </button>
          ))}
          <form className="inline-form" onSubmit={addSpot}>
            <input className="input" placeholder="Add a spot, e.g. Corner Café" value={newSpot} onChange={e => setNewSpot(e.target.value)} maxLength={80} aria-label="New spot name" />
            <button className="btn secondary" disabled={!newSpot.trim()}>Add</button>
          </form>
        </div>
      )}

      <h2 className="eyebrow">Your gangs</h2>
      <p className="section-note">Who you can share with. Tap one to invite or remove people.</p>
      {circles === null ? <div className="skeleton" /> : (
        <div className="list">
          {circles.length === 0 && <div className="row" style={{ cursor: 'default' }}><span className="section-note" style={{ margin: 0 }}>Make a gang for each group you hang out with, like Sports or Game Night.</span></div>}
          {circles.map(c => (
            <button key={c.id} className="row" onClick={() => setOpenCircle(c.id)}>
              <Avatar name={c.name} square />
              <span className="row-main">
                <span className="row-title">{c.name}</span>
                <span className="row-sub" style={{ display: 'block' }}>
                  {c.members.length ? c.members.map(m => firstName(m.profile?.display_name)).join(', ') : 'No members yet'}
                </span>
              </span>
              <span className="row-chev">Manage <Icon name="chevron" size={16} /></span>
            </button>
          ))}
          <form className="inline-form" onSubmit={addCircle}>
            <input className="input" placeholder="New gang, e.g. Run club" value={newCircle} onChange={e => setNewCircle(e.target.value)} maxLength={60} aria-label="New gang name" />
            <button className="btn secondary" disabled={!newCircle.trim()}>Create</button>
          </form>
        </div>
      )}

      {joined && joined.length > 0 && (<>
        <h2 className="eyebrow">Gangs you're in</h2>
        <div className="list">
          {joined.map(c => (
            <div key={c.id} className="row" style={{ cursor: 'default' }}>
              <Avatar name={c.name} square />
              <span className="row-main">
                <span className="row-title">{c.name}</span>
                <span className="row-sub" style={{ display: 'block' }}>{firstName(c.owner?.display_name)}'s circle</span>
              </span>
              <button className="btn quiet" onClick={() => leave(c)} disabled={busy === c.id} aria-label={`Leave ${c.name}`}>{busy === c.id ? 'Leaving…' : 'Leave'}</button>
            </div>
          ))}
        </div>
      </>)}

      <div className="dock"><div className="dock-inner">
        <button className="btn primary big block" onClick={() => setSheetSpot(null)} disabled={!spots}><Icon name="pin" size={20} /> Check in</button>
      </div></div>

      {openCircle && circles?.find(c => c.id === openCircle) && (
        <CircleSheet circle={circles.find(c => c.id === openCircle)!} onClose={() => setOpenCircle(null)} onChanged={load} />
      )}
      {sheetSpot !== false && spots && circles && (
        <CheckInSheet spots={spots} circles={circles} initialSpot={sheetSpot} myName={name} usual={usual}
          onClose={() => setSheetSpot(false)} onShared={() => { setSheetSpot(false); load(); flash('You’re live. Your gangs can see it now.'); }} />
      )}
      <Toast text={toast} />
    </main>
  );
}

const total = (c: CheckIn) => new Date(c.ends_at).getTime() - new Date(c.starts_at).getTime();

function MyCard({ c, now, busy, onStop, circles, games, onChanged }: { c: CheckIn; now: number; busy: boolean; onStop: () => void; circles: Circle[]; games: Games | null; onChanged: () => Promise<void> }) {
  const left = new Date(c.ends_at).getTime() - now;
  const aud = c.audiences.map(a => a.circle).filter(Boolean) as { id: string; name: string }[];
  const game = games?.[c.id];
  const people = new Set(aud.flatMap(a => circles.find(x => x.id === a.id)?.members.map(m => m.user_id) ?? []));
  return (
    <article className="card mine" aria-label={`Your check-in at ${c.spot?.name}`}>
      <div className="card-head">
        <div>
          <span className="pill live"><Icon name="bolt" size={12} /> Sharing</span>
          <div className="card-title" style={{ marginTop: 6 }}>{c.spot?.name}</div>
          <div className="card-sub">Visible to {aud.map(a => a.name).join(' + ') || 'only you'} · {people.size} {people.size === 1 ? 'person' : 'people'}</div>
        </div>
        <div className="countdown" aria-live="off" aria-label={`${fmtLeft(left)} left`}><Ring left={left} total={total(c)}>{fmtLeft(left)}</Ring></div>
      </div>
      <div className="card-why">{c.message}</div>
      {c.invite_note && <div className="card-note">{c.invite_note}</div>}
      {(c.responses.length > 0 || !game?.guests.length) && <div className="card-meta who-row">
        {c.responses.length > 0 && <span className="avatar-stack">{c.responses.map(r => <Avatar key={r.user_id} name={r.who?.display_name ?? '?'} size={28} />)}</span>}
        <span>{c.responses.length ? `Coming: ${c.responses.map(r => firstName(r.who?.display_name)).join(', ')}` : 'No one has said they’re coming yet'}</span>
      </div>}
      {games && <HostGame checkInId={c.id} game={game} onChanged={onChanged} />}
      {/* One set of share buttons at a time: an open game link has its own. */}
      {!(game && isOpen(game)) && <ShareToChat label="Nudge a group chat" text={`I'm out right now. Open Motion to see where and how long: ${checkInLink(c.id)}`} />}
      <div className="card-actions">
        <button className="btn danger block" onClick={onStop} disabled={busy}>{busy ? 'Stopping…' : 'Stop sharing'}</button>
      </div>
    </article>
  );
}

function FriendCard({ c, me, now, busy, onToggle, game }: { c: CheckIn; me: string; now: number; busy: boolean; onToggle: () => void; game?: Game }) {
  const left = new Date(c.ends_at).getTime() - now;
  const coming = c.responses.some(r => r.user_id === me);
  const others = c.responses.filter(r => r.user_id !== me);
  const full = !!game && spotsLeft(game) === 0 && !coming;
  return (
    <article className="card" aria-label={`${firstName(c.host?.display_name)} at ${c.spot?.name}`}>
      <div className="card-head">
        <div className="who-row">
          <Avatar name={c.host?.display_name ?? '?'} size={40} />
          <div>
            <div className="card-sub">{firstName(c.host?.display_name)} is at</div>
            <div className="card-title">{c.spot?.name}</div>
          </div>
        </div>
        <div className="countdown" aria-label={`${fmtLeft(left)} left`}><Ring left={left} total={total(c)}>{fmtLeft(left)}</Ring></div>
      </div>
      <div className="card-why">{c.message}</div>
      {c.invite_note && <div className="card-note">{c.invite_note}</div>}
      {game && <div className="card-meta">{spotsLeft(game) ? spotsText(spotsLeft(game)) : 'All spots taken'}</div>}
      {others.length > 0 && <div className="card-meta">Also coming: {others.map(r => firstName(r.who?.display_name)).join(', ')}</div>}
      <div className="card-actions">
        <button className={`btn block ${coming ? 'on' : 'secondary'}`} onClick={onToggle} disabled={busy || full} aria-pressed={coming}>
          <Icon name={coming ? 'check' : 'hand'} /> {coming ? 'You’re coming · Undo' : full ? 'This game is full' : 'I’m coming'}
        </button>
      </div>
    </article>
  );
}
