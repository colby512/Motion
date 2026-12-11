import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from '../supabase';
import { formatEventDate, RSVP_CHOICES } from './rsvp';
import type { EventDetails, RsvpStatus } from './rsvp';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function GuestResponse({ token }: { token: string }) {
  const guestToken = useRef<string | null>(null);
  const [name, setName] = useState('');
  const [status, setStatus] = useState<RsvpStatus | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim() || !status) return;
    setBusy(true);
    setError('');
    setSaved(false);
    if (!guestToken.current) {
      const storageKey = `motion-rsvp-v1:${token}`;
      const generated = crypto.randomUUID();
      try {
        guestToken.current = localStorage.getItem(storageKey) || generated;
        localStorage.setItem(storageKey, guestToken.current);
      } catch {
        guestToken.current = generated;
      }
    }
    const result = await supabase.rpc('submit_public_event_rsvp', {
      p_token: token, p_guest_token: guestToken.current, p_guest_name: name.trim(), p_status: status,
    });
    setBusy(false);
    if (result.data === 'saved') setSaved(true);
    else if (result.data === 'full') setError('This hang is full. It can’t accept new guest RSVPs.');
    else if (result.data === 'unavailable') setError('This RSVP link is no longer available.');
    else setError("Couldn't save your RSVP. Try again.");
  };

  return (
    <form onSubmit={submit}>
      <label className="field">
        <span className="field-label">Your name</span>
        <input className="input" autoComplete="name" value={name} maxLength={60}
          onChange={e => setName(e.target.value)} required />
      </label>
      <label className="field">
        <span className="field-label">RSVP</span>
        <select className="input" value={status} onChange={e => setStatus(e.target.value as RsvpStatus | '')} required>
          <option value="">Choose a response</option>
          {RSVP_CHOICES.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
        </select>
      </label>
      <button className="btn primary block" disabled={busy || !name.trim() || !status}>
        {busy ? 'Sending…' : 'Send RSVP'}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
      {saved && <p className="privacy-note" role="status">Your response was sent to the host.</p>}
    </form>
  );
}

export default function PublicRsvp({ token }: { token: string }) {
  const valid = uuid.test(token);
  const [event, setEvent] = useState<EventDetails | null>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    void supabase.rpc('get_public_event', { p_token: token }).abortSignal(controller.signal)
      .maybeSingle().then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setError(!!error);
        if (!error) setEvent(data as EventDetails | null);
      });
    return () => controller.abort();
  }, [attempt, token, valid]);

  return (
    <main className="app events">
      <p className="eyebrow">Motion · Planned hang</p>
      {error ? <p className="error" role="alert">Couldn't load this event.
        <button className="btn quiet" onClick={() => { setError(false); setAttempt(n => n + 1); }}>Retry</button>
      </p> : !valid || event === null ? <div className="empty">This RSVP link is unavailable.</div> :
        event === undefined ? <div className="skeleton" role="status" aria-label="Loading event" /> :
          <article className="card">
            <h1 className="card-title">{event.title}</h1>
            <p className="card-sub">{event.place_name} · <time dateTime={event.starts_at}>{formatEventDate(event.starts_at)}</time></p>
            <p className="privacy-note">No account needed. The host can share your response with the event’s gang.</p>
            <GuestResponse key={token} token={token} />
          </article>}
    </main>
  );
}
