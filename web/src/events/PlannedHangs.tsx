import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from '../supabase';
import { ShareToChat } from '../chat';
import { formatEventDate, RSVP_CHOICES } from './rsvp';
import type { EventDetails, RsvpStatus } from './rsvp';

type Circle = { id: string; name: string; owner_id: string };
type Response = {
  id: string;
  user_id: string | null;
  display_name: string;
  status: RsvpStatus;
};
type PlannedEvent = EventDetails & {
  id: string;
  host_id: string;
  rsvps_visible: boolean;
  guest_rsvp_limit: number;
  event_rsvps: Response[];
};

const AUDIENCES: { value: 'friends' | 'fof' | 'public'; label: string; reach: string }[] = [
  { value: 'friends', label: 'Friends', reach: 'Only the gang you pick.' },
  { value: 'fof', label: 'Friend of a friend', reach: 'Also people who share a gang with them, 1–3 steps out, up to your RSVP limit.' },
  { value: 'public', label: 'Public', reach: 'Anyone signed in to Motion.' },
];

function NewHang({ circles, userId, onCreated }: { circles: Circle[]; userId: string; onCreated: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [audience, setAudience] = useState<'' | 'friends' | 'fof' | 'public'>('');

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = new FormData(form);
    const title = String(fields.get('title')).trim();
    const place = String(fields.get('place')).trim();
    const startsAt = new Date(String(fields.get('startsAt')));
    const circle = String(fields.get('circle'));
    if (!title || !place || !circle || Number.isNaN(startsAt.getTime())) {
      setError('Enter a title, place, time and gang.');
      return;
    }
    if (!audience) { setError('Choose who can see this hang.'); return; }
    const depth = Number(fields.get('depth'));
    const limit = Number(fields.get('limit'));
    if (audience === 'fof' && !(depth >= 1 && depth <= 3 && limit >= 1)) {
      setError('Pick how far it reaches and an RSVP limit.');
      return;
    }
    setBusy(true);
    setError('');
    const { error } = await supabase.from('events').insert({
      title, place_name: place, starts_at: startsAt.toISOString(), circle_id: circle, audience,
      ...(audience === 'fof' ? { fof_depth: depth, rsvp_limit: limit } : {}),
    });
    setBusy(false);
    if (error) setError("Couldn't create this hang. Try again.");
    else { form.reset(); setAudience(''); onCreated(); }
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
          <option value="">Pick a gang</option>
          {circles.map(circle => (
            <option key={circle.id} value={circle.id}>
              {circle.name} · {circle.owner_id === userId ? 'yours' : 'joined'}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <legend className="field-label">Who can see it</legend>
        {AUDIENCES.map(a => (
          <label key={a.value} className={`choice ${audience === a.value ? 'on' : ''}`}>
            <input type="radio" name="audience" value={a.value} checked={audience === a.value} onChange={() => setAudience(a.value)} />
            <span style={{ flex: 1, minWidth: 0 }}><span className="row-title">{a.label}</span><span className="row-sub" style={{ display: 'block', whiteSpace: 'normal' }}>{a.reach}</span></span>
          </label>
        ))}
      </fieldset>
      {audience === 'fof' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <label className="field">
            <span className="field-label">Reach</span>
            <select className="input" name="depth" defaultValue="" required>
              <option value="">Pick</option>
              <option value="1">1 step out</option>
              <option value="2">2 steps out</option>
              <option value="3">3 steps out</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">RSVP limit</span>
            <input className="input" type="number" name="limit" min={1} max={500} inputMode="numeric" required />
          </label>
        </div>
      )}
      <p className="section-note">Hangs never show anyone's check-ins, whoever can see them.</p>
      <button className="btn primary block" disabled={busy}>{busy ? 'Creating…' : 'Create hang'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

function LinkControls({ eventId, title }: { eventId: string; title: string }) {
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
          <ShareToChat text={`${title}: RSVP here, no app needed ${new URL(`/e/${token}`, window.location.origin).href}`} />
          <button className="btn secondary" disabled={busy} onClick={() => void changeLink(false)}>Disable RSVP link</button>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

function GuestLimit({ eventId, limit, refresh }: { eventId: string; limit: number; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const saveLimit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = Number(new FormData(e.currentTarget).get('guestLimit'));
    setBusy(true);
    setMessage('');
    const { error } = await supabase.from('events')
      .update({ guest_rsvp_limit: value }).eq('id', eventId).select('id').single();
    setBusy(false);
    setError(!!error);
    setMessage(error ? "Couldn't save the guest limit. Try again." : 'Guest limit saved.');
    if (!error) refresh();
  };

  return (
    <form className="invite-link" onSubmit={saveLimit}>
      <label>
        <span className="field-label">Guest RSVP limit</span>
        <input key={limit} className="input guest-limit-input" type="number" name="guestLimit"
          min={1} max={500} step={1} defaultValue={limit} required />
      </label>{' '}
      <button className="btn secondary" disabled={busy}>{busy ? 'Saving…' : 'Save limit'}</button>
      <p className="card-note">Counts responses from the public link only. Gang RSVPs are not limited.</p>
      {message && <p className={error ? 'error' : 'card-note'} role={error ? 'alert' : 'status'}>{message}</p>}
    </form>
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

  const toggleVisibility = async () => {
    setBusy(true);
    setError('');
    const { error } = await supabase.from('events')
      .update({ rsvps_visible: !event.rsvps_visible }).eq('id', event.id).select('id').single();
    setBusy(false);
    if (error) setError("Couldn't change who can see RSVPs. Try again.");
    else refresh();
  };

  return (
    <article className="card">
      <h3 className="card-title">{event.title}</h3>
      <p className="card-sub">{event.place_name} · <time dateTime={event.starts_at}>{formatEventDate(event.starts_at)}</time></p>
      {(host || event.rsvps_visible) && (
        <>
          <h4 className="eyebrow">RSVPs</h4>
          {event.event_rsvps.length ? (
            <ul className="card-note">
              {event.event_rsvps.map(r => (
                <li key={r.id}>{r.display_name} · {RSVP_CHOICES.find(c => c.value === r.status)?.label}</li>
              ))}
            </ul>
          ) : <p className="card-note">No responses yet.</p>}
        </>
      )}
      {host ? (
        <>
          <button className="btn secondary" disabled={busy} aria-pressed={event.rsvps_visible}
            onClick={() => void toggleVisibility()}>Share RSVPs with the gang</button>
          <p className="card-note">{event.rsvps_visible
            ? 'Everyone in the gang can see all RSVPs.'
            : 'Only you can see all RSVPs. Others see only their own.'}</p>
          <LinkControls eventId={event.id} title={event.title} />
          <GuestLimit eventId={event.id} limit={event.guest_rsvp_limit} refresh={refresh} />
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
  const [circles, setCircles] = useState<Circle[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refresh = () => setAttempt(n => n + 1);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      supabase.from('events')
        .select('id, host_id, title, place_name, starts_at, rsvps_visible, guest_rsvp_limit, event_rsvps(id, user_id, display_name, status)')
        .order('starts_at').abortSignal(controller.signal),
      supabase.from('circles').select('id, name, owner_id').order('name').abortSignal(controller.signal),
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
        : <p className="empty">No hangs have been planned with your gangs yet.</p>}
      <h2 className="eyebrow">Come hang with the gang</h2>
      {circles.length ? <NewHang circles={circles} userId={userId} onCreated={refresh} />
        : <p className="empty">Join or start a gang to plan a hang.</p>}
    </>
  );
}
