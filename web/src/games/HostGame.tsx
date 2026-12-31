// The host's side of a game link, inside their live check-in card.
import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { Avatar, Icon } from '../ui';
import { ShareToChat } from '../chat';
import { clock, inviteText, isOpen, spotsLeft, spotsText } from './games';
import type { Game } from './games';

export default function HostGame({ checkInId, game, onChanged }: { checkInId: string; game: Game | undefined; onChanged: () => Promise<void> }) {
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const left = game ? spotsLeft(game) : 0;
  const open = !!game && isOpen(game);

  useEffect(() => {
    if (!open || code) return;
    supabase.rpc('game_link_code', { p_check_in_id: checkInId }).then(({ data }) => { if (data) setCode(data as string); });
  }, [open, code, checkInId]);

  const run = async (call: PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true); setErr(null);
    const { error } = await call;
    if (error) setErr(`Couldn't change the link: ${error.message}`);
    await onChanged();
    setBusy(false);
  };
  const ask = (more: number) => run(supabase.rpc('open_game_link', { p_check_in_id: checkInId, p_more: more })
    .then(r => { if (r.data) setCode(r.data as string); return r; }));

  return (
    <section className="game" aria-label="Game link">
      {game && (
        <p className="game-status" role="status">
          <strong>{open ? spotsText(left) : game.closed ? 'Link closed' : 'Your game is full'}</strong>
          <span>
            {open ? `The link closes when ${left === 1 ? 'it’s' : 'they’re'} gone.` : `The link turns new people away${game.closed ? '' : ' unless someone drops out'}.`}
            {!open && game.guests.length > 0 && ' People already in still see the place.'}
          </span>
        </p>
      )}
      {game && game.guests.length > 0 && (
        <ul className="game-guests">
          {game.guests.map(g => (
            <li key={g.id} className="who-row">
              <Avatar name={g.name} size={28} />
              <span className="row-main"><span className="row-title">{g.name}</span> <span className="game-when">by {clock(g.arrives_at)}</span></span>
              <button type="button" className="btn quiet" disabled={busy} aria-label={`Remove ${g.name}`}
                onClick={() => run(supabase.rpc('remove_game_guest', { p_guest_id: g.id }))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {!open && (<>
        <span className="field-label">{game ? 'Need more people?' : 'Short of players? Get a link anyone can answer, no account needed'}</span>
        <div className="chips" role="group" aria-label="How many more people you need">
          {[1, 2, 3].map(n => <button key={n} type="button" className="chip" disabled={busy} onClick={() => ask(n)}>{n} more</button>)}
        </div>
      </>)}
      {open && code && (<>
        <ShareToChat label="Send the game link" text={inviteText(left, code)} />
        <p className="card-note">The place stays hidden until someone takes a spot. A forwarded link works for whoever has it.</p>
      </>)}
      {game && !game.closed && (
        <button type="button" className="btn quiet" disabled={busy}
          onClick={() => run(supabase.rpc('close_game_link', { p_check_in_id: checkInId }))}><Icon name="x" /> Close the link</button>
      )}
      {err && <div className="error" role="alert">{err}</div>}
    </section>
  );
}
