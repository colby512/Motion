import { useEffect, useMemo, useState } from 'react';
import { supabase, firstName } from './supabase';
import { Avatar, Icon } from './ui';
import type { Circle, Spot } from './supabase';

const DURATIONS = [15, 30, 45, 60, 90, 120];
const PRESETS = ['Need a fourth', 'One seat open', 'Come say hi', 'Working here, join me'];
const STEPS = ['Spot', 'Who', 'Why', 'How long', 'Preview'];

type Props = {
  spots: Spot[]; circles: Circle[]; initialSpot: string | null; myName: string; usual: Record<string, string[]>;
  onClose: () => void; onShared: () => void;
};

export default function CheckInSheet({ spots, circles, initialSpot, myName, usual, onClose, onShared }: Props) {
  const [step, setStep] = useState(initialSpot ? 1 : 0);
  const [spotId, setSpotId] = useState<string | null>(initialSpot);
  const [circleIds, setCircleIds] = useState<string[]>([]); // never preselected
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [minutes, setMinutes] = useState(45);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [remember, setRemember] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const spot = spots.find(s => s.id === spotId);
  // Usual circles are a suggestion the host taps; they are never preselected.
  const usualIds = (spotId && usual[spotId]?.filter(id => circles.some(c => c.id === id))) || [];
  const usualNames = circles.filter(c => usualIds.includes(c.id)).map(c => c.name);
  const sameAsUsual = usualIds.length > 0 && usualIds.length === circleIds.length && usualIds.every(id => circleIds.includes(id));
  const chosen = circles.filter(c => circleIds.includes(c.id));
  const audience = useMemo(() => {
    const m = new Map<string, string>();
    chosen.forEach(c => c.members.forEach(x => m.set(x.user_id, firstName(x.profile?.display_name))));
    return [...m.values()].sort();
  }, [chosen]);

  const canNext = [!!spotId, circleIds.length > 0, message.trim().length > 0, minutes > 0, true][step];
  const toggleCircle = (id: string) => setCircleIds(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]);

  const share = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc('share_check_in', {
      p_spot_id: spotId, p_circle_ids: circleIds, p_message: message.trim(), p_invite_note: note.trim() || null, p_minutes: minutes,
    });
    if (error) { setBusy(false); setErr(`Couldn't share: ${error.message}`); return; }
    if (remember && spotId) {
      await supabase.from('spot_usual_circles').delete().eq('spot_id', spotId);
      await supabase.from('spot_usual_circles').insert(circleIds.map(circle_id => ({ spot_id: spotId, circle_id })));
    }
    setBusy(false);
    onShared();
  };

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet-head">
          <div>
            <div className="sheet-step">Step {step + 1} of {STEPS.length}</div>
            <h2 className="sheet-title" id="sheet-title">
              {['Where are you?', 'Who can see it?', 'Why should they come?', 'How long are you here?', 'Check before you share'][step]}
            </h2>
          </div>
          <button className="btn quiet" onClick={onClose}>Cancel</button>
        </div>
        <div className="progress" aria-hidden>{STEPS.map((s, i) => <span key={s} className={i <= step ? 'done' : ''} />)}</div>

        <div className="sheet-body">
          {step === 0 && (spots.length === 0
            ? <div className="empty">Save a spot first from the Home screen, for example the courts you play at.</div>
            : spots.map(s => (
              <button key={s.id} className="choice" role="radio" aria-checked={spotId === s.id} onClick={() => setSpotId(s.id)}>
                <Avatar name={s.name} square />
                <span className="row-main row-title">{s.name}</span>
              </button>
            )))}

          {step === 1 && (<>
            <p className="section-note">Pick one or more circles. Only the people listed will see this, and only until it ends.</p>
            {usualIds.length > 0 && !sameAsUsual && (
              <button className="btn secondary block" style={{ marginBottom: 12 }} onClick={() => setCircleIds(usualIds)}>
                Use your usual for {spot?.name}: {usualNames.join(' + ')}
              </button>
            )}
            {circles.length === 0 && <div className="empty">You don't have any circles yet, so there's no one to share with.</div>}
            {circles.map(c => (
              <button key={c.id} className="choice" role="checkbox" aria-checked={circleIds.includes(c.id)} onClick={() => toggleCircle(c.id)}>
                <span className="check" aria-hidden>{circleIds.includes(c.id) ? '✓' : ''}</span>
                <span className="row-main">
                  <span className="row-title">{c.name}</span>
                  <span className="row-sub" style={{ display: 'block' }}>
                    {c.members.length} {c.members.length === 1 ? 'person' : 'people'}: {c.members.map(m => firstName(m.profile?.display_name)).join(', ') || 'nobody yet'}
                  </span>
                </span>
              </button>
            ))}
            {circleIds.length > 0 && !sameAsUsual && (
              <button className="choice" role="checkbox" aria-checked={remember} onClick={() => setRemember(r => !r)}>
                <span className="check" aria-hidden>{remember ? '✓' : ''}</span>
                <span className="row-main">
                  <span className="row-title">Suggest these next time at {spot?.name}</span>
                  <span className="row-sub" style={{ display: 'block' }}>Shown as a one-tap option, never picked for you</span>
                </span>
              </button>
            )}
          </>)}

          {step === 2 && (<>
            <div className="chips">
              {PRESETS.map(p => <button key={p} className="chip" aria-pressed={message === p} onClick={() => setMessage(p)}>{p}</button>)}
            </div>
            <label className="field">
              <span className="field-label">Why join</span>
              <input className="input" value={message} onChange={e => setMessage(e.target.value)} maxLength={140} placeholder="Need a fourth" />
            </label>
            <label className="field">
              <span className="field-label">Invite note (optional)</span>
              <textarea className="input" value={note} onChange={e => setNote(e.target.value)} maxLength={200} placeholder="Beginners welcome. Bring a paddle if you have one." />
            </label>
          </>)}

          {step === 3 && (<>
            <div className="chips" role="radiogroup" aria-label="Duration">
              {DURATIONS.map(d => (
                <button key={d} className="chip" aria-pressed={minutes === d} onClick={() => setMinutes(d)}>
                  {d < 60 ? `${d} min` : `${d / 60} hr${d > 60 ? 's' : ''}`}
                </button>
              ))}
            </div>
            <p className="section-note">Sharing ends on its own after this. You can stop any time.</p>
          </>)}

          {step === 4 && (<>
            <div className="preview">
              <div className="card-sub">{firstName(myName)} is at</div>
              <div className="card-title">{spot?.name}</div>
              <div className="card-why">{message}</div>
              {note.trim() && <div className="card-note">{note.trim()}</div>}
              <div className="card-meta">For {minutes} min</div>
              <div className="preview-who">
                <strong>Who can see this: {audience.length} {audience.length === 1 ? 'person' : 'people'}</strong> in {chosen.map(c => c.name).join(' + ')}
                <ul>{audience.map(n => <li key={n} className="who-row"><Avatar name={n} size={28} />{n}</li>)}</ul>
              </div>
            </div>
            <p className="privacy-note">Everyone else sees nothing. No map, no location, no history for friends. It disappears when time runs out or you stop.</p>
          </>)}
          {err && <div className="error" role="alert">{err}</div>}
        </div>

        <div className="sheet-foot">
          {step > 0 && <button className="btn secondary" onClick={() => setStep(s => s - 1)} disabled={busy}>Back</button>}
          {step < 4
            ? <button className="btn primary" onClick={() => setStep(s => s + 1)} disabled={!canNext}>Next</button>
            : <button className="btn primary" onClick={share} disabled={busy || !circleIds.length}>{busy ? 'Sharing…' : <><Icon name="share" /> {`Share with ${audience.length} ${audience.length === 1 ? 'person' : 'people'}`}</>}</button>}
        </div>
      </section>
    </>
  );
}
