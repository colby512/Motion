// /c/<id>: where a group-chat nudge lands. The chat message itself says nothing about the
// place; this page asks Postgres (RLS) for the check-in, so only the host and the gangs it
// was shared with ever see where. Everyone else gets the same neutral answer.
import { useEffect, useState } from 'react';
import { supabase, CHECK_IN_SELECT, firstName, fmtLeft } from './supabase';
import type { CheckIn } from './supabase';
import { Avatar, Icon } from './ui';
import { loadGames, spotsLeft, spotsText } from './games/games';
import type { Game } from './games/games';

export default function SharedCheckIn({ id, me, onDone }: { id: string; me: string; onDone: () => void }) {
  const [c, setC] = useState<CheckIn | null | undefined>(undefined);
  const [game, setGame] = useState<Game>();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setErr(null);
    const [{ data, error }, games] = await Promise.all([
      supabase.from('check_ins').select(CHECK_IN_SELECT).eq('id', id)
        .is('ended_at', null).gt('ends_at', new Date().toISOString()).maybeSingle(),
      loadGames(),
    ]);
    setGame(games?.[id]);
    if (error) setErr(`Couldn't load this: ${error.message}`); else setC((data as unknown as CheckIn) ?? null);
  };
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const coming = !!c?.responses.some(r => r.user_id === me);
  const full = !!game && spotsLeft(game) === 0 && !coming;
  const toggle = async () => {
    if (!c) return;
    setBusy(true);
    const { error } = coming
      ? await supabase.from('check_in_responses').delete().eq('check_in_id', c.id).eq('user_id', me)
      : await supabase.from('check_in_responses').insert({ check_in_id: c.id });
    setBusy(false);
    await load();
    if (error) setErr(`Couldn't save that: ${error.message}`);
  };

  return (
    <main className="app signin">
      <div className="eyebrow">Shared from a group chat</div>
      {err && <div className="error" role="alert">{err} <button className="btn quiet" onClick={load}>Retry</button></div>}
      {c === undefined && !err && <div className="skeleton" role="status" aria-label="Loading" />}
      {c === null && (
        <div className="card">
          <div className="card-why">Nothing to show you here.</div>
          <div className="card-note">Either this check-in has ended, or it wasn't shared with a gang you're in. Ask the person who sent it to add you to their gang.</div>
        </div>
      )}
      {c && (
        <article className="card" aria-label={`${firstName(c.host?.display_name)} at ${c.spot?.name}`}>
          <div className="who-row">
            <Avatar name={c.host?.display_name ?? '?'} size={40} />
            <div>
              <div className="card-sub">{firstName(c.host?.display_name)} is at</div>
              <div className="card-title">{c.spot?.name}</div>
            </div>
          </div>
          <div className="card-why">{c.message}</div>
          {c.invite_note && <div className="card-note">{c.invite_note}</div>}
          <div className="card-meta">{fmtLeft(new Date(c.ends_at).getTime() - Date.now())} left</div>
          {game && <div className="card-meta">{spotsLeft(game) ? spotsText(spotsLeft(game)) : 'All spots taken'}</div>}
          {c.host_id !== me && (
            <div className="card-actions">
              <button className={`btn block ${coming ? 'on' : 'secondary'}`} onClick={toggle} disabled={busy || full} aria-pressed={coming}>
                <Icon name={coming ? 'check' : 'hand'} /> {coming ? 'You’re coming · Undo' : full ? 'This game is full' : 'I’m coming'}
              </button>
            </div>
          )}
        </article>
      )}
      <button className="btn quiet" onClick={onDone}>Go to Home <Icon name="chevron" size={16} /></button>
    </main>
  );
}
