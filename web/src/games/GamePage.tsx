// /g/<code>: a friend with no account takes an open spot. Postgres decides what this page
// may know: until the visitor holds a spot, it never receives the place or the host's note.
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from '../supabase';
import { Icon } from '../ui';
import { clock, isGameCode } from './games';

type Status = 'open' | 'full' | 'closed' | 'over' | 'in' | 'removed' | 'member';
type Preview = {
  status: Status; host_name: string | null; spots_left: number | null; ends_at: string | null;
  place: string | null; note: string | null; arrives_at: string | null; check_in_id: string | null;
};
const ARRIVALS = [5, 10, 20, 30];

// The token is what lets this browser see the place again. It never leaves this device
// except in calls about this one game.
function guestToken(code: string) {
  const key = `motion-game-v1:${code}`;
  const made = crypto.randomUUID();
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    localStorage.setItem(key, made);
  } catch { /* private window: the token lasts until this page closes */ }
  return made;
}

function Game({ code }: { code: string }) {
  const [token] = useState(() => guestToken(code));
  const [game, setGame] = useState<Preview | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState(10);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('preview_game_link', { p_code: code, p_guest_token: token });
    if (error) { setErr("Couldn't load this game. Check your connection."); return; }
    setErr(null);
    setGame((data as Preview[])[0] ?? null);
  }, [code, token]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  const minutesLeft = game?.ends_at ? (new Date(game.ends_at).getTime() - Date.now()) / 60000 : 0;
  const arrivals = ARRIVALS.filter(m => m < minutesLeft);
  const eta = arrivals.includes(minutes) ? minutes : arrivals[arrivals.length - 1] ?? 0;

  const take = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc('take_game_spot', { p_code: code, p_guest_token: token, p_name: name.trim(), p_minutes: eta });
    await load();
    if (error) setErr("Couldn't take the spot. Try again.");
    setBusy(false);
  };
  const leave = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('leave_game_spot', { p_code: code, p_guest_token: token });
    await load();
    if (error) setErr("Couldn't tell them. Try again.");
    setBusy(false);
  };

  const retry = err && <div className="error" role="alert">{err} <button className="btn quiet" onClick={load}>Retry</button></div>;
  if (game === undefined) return retry || <div className="skeleton" role="status" aria-label="Loading the game" />;
  const host = game?.host_name ?? 'Your friend';
  const say = (title: string, body: string) => <><h1>{title}</h1><p className="lede">{body}</p>{retry}</>;

  if (!game) return say('This link isn’t right', 'Check that you copied the whole link, or ask for it again.');
  switch (game.status) {
    case 'over': return say('This game is over', 'The link has ended.');
    case 'full': return say('This game is full', 'No need to head over. If someone drops out, this page opens up again.');
    case 'closed': return say(`${host} closed this link`, `They have who they need. Ask ${host} if you still want to come.`);
    case 'removed': return say('This spot isn’t yours any more', `Check with ${host} before you head over.`);
    case 'member': return (<>
      <h1>{host} shared this with your gang</h1>
      <p className="lede">You’re signed in, so you can see it and answer in Motion.</p>
      <a className="btn primary big block" href={`/c/${game.check_in_id}`}>Open it in Motion</a>
    </>);
    case 'in': return (<>
      <span className="pill live"><Icon name="check" size={12} /> You’re in</span>
      <h1>{host} expects you by {clock(game.arrives_at!)}</h1>
      <div className="card">
        <div className="card-sub">Where</div>
        <div className="card-title">{game.place}</div>
        {game.note && <div className="card-note">{game.note}</div>}
        <div className="card-meta">Until {clock(game.ends_at!)}</div>
      </div>
      {retry}
      <button className="btn danger block" onClick={leave} disabled={busy}>I can’t make it</button>
      <p className="foot-note">This page works in this browser until the game ends.</p>
    </>);
    default: return (
      <form onSubmit={take}>
        <h1>{host} needs {game.spots_left === 1 ? 'one more' : `${game.spots_left} more`} right now</h1>
        <p className="lede">Until {clock(game.ends_at!)}. You’ll see the place once you’re in.</p>
        <label className="field">
          <span className="field-label">Your first name</span>
          <input className="input" autoComplete="given-name" value={name} maxLength={40} onChange={e => setName(e.target.value)} required />
        </label>
        {arrivals.length > 0 && <>
          <span className="field-label">I can be there in</span>
          <div className="chips" role="group" aria-label="I can be there in">
            {arrivals.map(m => <button key={m} type="button" className="chip" aria-pressed={eta === m} onClick={() => setMinutes(m)}>{m} min</button>)}
          </div>
        </>}
        {retry}
        <button className="btn primary big block" disabled={busy || !name.trim()}>{busy ? 'Taking it…' : 'Take the spot'}</button>
        <p className="foot-note">No app and no account. {host} sees your name and when you’ll arrive, until the game ends.</p>
      </form>
    );
  }
}

export default function GamePage({ code }: { code: string }) {
  return (
    <main className="app signin game-page">
      <div className="eyebrow">Motion</div>
      {isGameCode(code) ? <Game code={code} /> : <><h1>This link isn’t right</h1><p className="lede">Check that you copied the whole link, or ask for it again.</p></>}
    </main>
  );
}
