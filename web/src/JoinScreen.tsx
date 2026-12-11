import { useEffect, useState } from 'react';
import { supabase, firstName } from './supabase';

type Preview = { circle_name: string; inviter_name: string; status: 'ok' | 'used' | 'expired' | 'own' | 'member' };

export default function JoinScreen({ code, onDone }: { code: string; onDone: () => void }) {
  const [preview, setPreview] = useState<Preview | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc('preview_circle_invite', { p_code: code }).then(({ data, error }) => {
      if (error) { setErr(error.message); setPreview(null); return; }
      setPreview((data as Preview[])[0] ?? null);
    });
  }, [code]);

  const accept = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc('accept_circle_invite', { p_code: code });
    setBusy(false);
    if (error) setErr(error.message); else onDone();
  };

  const who = firstName(preview?.inviter_name);
  const blocked: Record<string, string> = {
    used: 'This invite link was already used. Ask for a new one.',
    expired: 'This invite link has expired. Ask for a new one.',
    own: 'This is your own circle.',
    member: `You're already in ${preview?.circle_name}.`,
  };

  return (
    <main className="app signin">
      <div className="eyebrow">Circle invite</div>
      {preview === undefined && <div className="skeleton" />}
      {preview === null && <div className="empty">This invite link isn't valid. Check you copied the whole link, or ask for a new one.</div>}
      {preview && (
        <>
          <h1 style={{ fontSize: 'var(--t-xl)' }}>{who} invited you to {preview.circle_name}</h1>
          <p className="lede">When {who} checks in somewhere and shares it with {preview.circle_name}, you'll see the spot, how long they're there and why to come. Nothing else: no location, no history.</p>
          {preview.status === 'ok'
            ? <button className="btn primary big block" onClick={accept} disabled={busy}>{busy ? 'Joining…' : `Join ${preview.circle_name}`}</button>
            : <div className="empty">{blocked[preview.status]}</div>}
          <p className="foot-note">You can leave a circle any time from Home.</p>
        </>
      )}
      {err && <div className="error" role="alert">{err}</div>}
      <button className="btn quiet" style={{ marginTop: 16 }} onClick={onDone}>{preview?.status === 'ok' ? 'Not now' : 'Go to Home'}</button>
    </main>
  );
}
