import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from '../supabase';
import { formatEventDate, RSVP_CHOICES } from './rsvp';
import type { EventDetails, RsvpStatus } from './rsvp';

type OwnedCircle = { id: string; name: string };
type Response = {
  id: string;
  user_id: string | null;
  guest_name: string | null;
  status: RsvpStatus;
  person: { display_name: string } | null;
};
type PlannedEvent = EventDetails & {
  id: string;
  host_id: string;
  event_rsvps: Response[];
};

function NewHang({ circles, onCreated }: { circles: OwnedCircle[]; onCreated: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = new FormData(form);
    const title = String(fields.get('title')).trim();
    const place = String(fields.get('place')).trim();
    const startsAt = new Date(String(fields.get('startsAt')));
    const circle = String(fields.get('circle'));
    if (!title || !place || !circle || Number.isNaN(startsAt.getTime())) {
      setError('Enter a title, place, time and circle.');
      return;
    }
    setBusy(true);
    setError('');
    const { error } = await supabase.from('events').insert({
      title, place_name: place, starts_at: startsAt.toISOString(), circle_id: circle,
    });
    setBusy(false);
    if (error) setError("Couldn't create this hang. Try again.");
    else { form.reset(); onCreated(); }
  };

  return (
    <form className="card" onSubmit={create}>
      <label className="field">
        <span className="field-label">Title</span>
        <input className="input" name="title" maxLength={80} required />
      </label>
      <label className="field">
        <span className="field-label">Place name</span>
        <input className="input" name="place" maxLength={80} required />
      </label>
      <label className="field">
        <span className="field-label">Start time</span>
        <input className="input" type="datetime-local" name="startsAt" required />
      </label>
      <label className="field">
        <span className="field-label">Share with</span>
        <select className="input" name="circle" defaultValue="" required>
          <option value="">Choose a circle</option>
          {circles.map(circle => <option key={circle.id} value={circle.id}>{circle.name}</option>)}
        </select>
      </label>
      <p className="section-note">Only the selected circle can see this hang unless you enable an RSVP link.</p>
      <button className="btn primary block" disabled={busy}>{busy ? 'Creating…' : 'Create hang'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

function LinkControls({ eventId }: { eventId: string }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const changeLink = async (enable?: boolean) => {
    setBusy(true);
    setError('');
    const { data, error } = await supabase.rpc('event_rsvp_link', {
      p_event_id: eventId, ...(enable === undefined ? {} : { p_enable: enable }),
    });
    setBusy(false);
    if (error || (enable === true && !data)) setError("Couldn't update access to the link. Try again.");
    else setToken(data as string | null);
  };

  return (
    <div className="invite-link">
      {token === undefined ? (
        <button className="btn secondary" onClick={() => void changeLink()} disabled={busy}>Manage RSVP link</button>
      ) : token === null ? (
        <>
          <p className="section-note">Anyone with the link can see this event and RSVP, but cannot see check-ins.</p>
          <button className="btn secondary" disabled={busy} onClick={() => void changeLink(true)}>Enable RSVP link</button>
        </>
      ) : (
        <>
          <label className="field">
            <span className="field-label">Shareable RSVP link</span>
            <input className="input" readOnly value={new URL(`/e/${token}`, window.location.origin).href}
              onFocus={e => e.target.select()} />
          </label>
          <button className="btn secondary" disabled={busy} onClick={() => void changeLink(false)}>Disable RSVP link</button>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

function HangCard({ event, userId, refresh }: { event: PlannedEvent; userId: string; refresh: () => void }) {
  const host = event.host_id === userId;
  const own = event.event_rsvps.find(r => r.user_id === userId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reply = async (status: RsvpStatus) => {
    setBusy(true);
    setError('');
    const { error } = own
      ? await supabase.from('event_rsvps').update({ status }).eq('id', own.id).select('id').single()
      : await supabase.from('event_rsvps').insert({ event_id: event.id, status });
    setBusy(false);
    if (error) setError("Couldn't save your response. Try again.");
    else refresh();
  };

  return (
    <article className="card">
      <h3 className="card-title">{event.title}</h3>
      <p className="card-sub">{event.place_name} · <time dateTime={event.starts_at}>{formatEventDate(event.starts_at)}</time></p>
      {host ? (
        <>
          {event.event_rsvps.length ? (
            <ul className="card-note">
              {event.event_rsvps.map(r => (
                <li key={r.id}>{r.guest_name ?? r.person?.display_name ?? 'Circle member'} · {RSVP_CHOICES.find(c => c.value === r.status)?.label}</li>
              ))}
            </ul>
          ) : <p className="card-note">No responses yet.</p>}
          <LinkControls eventId={event.id} />
        </>
      ) : (
        <div className="card-actions">
          {RSVP_CHOICES.map(c => (
            <button key={c.value} className={own?.status === c.value ? 'btn on' : 'btn secondary'}
              aria-pressed={own?.status === c.value} disabled={busy || own?.status === c.value}
              onClick={() => void reply(c.value)}>{c.label}</button>
          ))}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </article>
  );
}

export default function PlannedHangs({ userId }: { userId: string }) {
  const [events, setEvents] = useState<PlannedEvent[] | null>(null);
  const [circles, setCircles] = useState<OwnedCircle[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refresh = () => setAttempt(n => n + 1);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      supabase.from('events')
        .select('id, host_id, title, place_name, starts_at, event_rsvps(id, user_id, guest_name, status, person:profiles(display_name))')
        .order('starts_at').abortSignal(controller.signal),
      supabase.from('circles').select('id, name').eq('owner_id', userId).order('name').abortSignal(controller.signal),
    ]).then(([eventResult, circleResult]) => {
      if (controller.signal.aborted) return;
      setError(!!eventResult.error || !!circleResult.error);
      if (!eventResult.error) setEvents(eventResult.data as unknown as PlannedEvent[]);
      if (!circleResult.error) setCircles(circleResult.data);
    });
    return () => controller.abort();
  }, [attempt, userId]);

  if (error) return <p className="error" role="alert">Couldn't load planned hangs.
    <button className="btn quiet" onClick={refresh}>Retry</button>
  </p>;
  if (!events || !circles) return <div className="skeleton" role="status" aria-label="Loading planned hangs" />;
  return (
    <>
      <h2 className="eyebrow">Your hangs</h2>
      {events.length ? events.map(event => <HangCard key={event.id} event={event} userId={userId} refresh={refresh} />)
        : <p className="empty">No hangs have been planned with your circles yet.</p>}
      <h2 className="eyebrow">Plan a hang</h2>
      {circles.length ? <NewHang circles={circles} onCreated={refresh} />
        : <p className="empty">You need a circle of your own to plan a hang.</p>}
    </>
  );
}
