import { useCallback, useEffect, useState } from 'react';
import { supabase, firstName } from './supabase';
import type { Circle } from './supabase';
import { Avatar, Icon } from './ui';
import { ShareToChat } from './chat';

type Invite = { id: string; code: string; created_at: string; expires_at: string; revoked_at: string | null; used_at: string | null; max_uses: number | null; use_count: number };

export const inviteUrl = (code: string) => `${window.location.origin}/join/${encodeURIComponent(code)}`;

export default function CircleSheet({ circle, onClose, onChanged }: { circle: Circle; onClose: () => void; onChanged: () => void }) {
  const [name, setName] = useState(circle.name);
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadInvites = useCallback(async () => {
    const { data, error } = await supabase.from('circle_invites')
      .select('id, code, created_at, expires_at, revoked_at, used_at, max_uses, use_count')
      .eq('circle_id', circle.id).is('revoked_at', null).is('used_at', null)
      .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false });
    if (error) setErr(`Couldn't load invites: ${error.message}`); else setInvites(data as Invite[]);
  }, [circle.id]);
  useEffect(() => { loadInvites(); }, [loadInvites]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const run = async (key: string, fn: () => PromiseLike<{ error: { message: string } | null }>, after?: () => void) => {
    setBusy(key); setErr(null);
    const { error } = await fn();
    setBusy(null);
    if (error) { setErr(error.message); return false; }
    after?.(); onChanged(); return true;
  };

  const rename = () => run('rename', () => supabase.from('circles').update({ name: name.trim() }).eq('id', circle.id));
  const remove = (userId: string) => run(userId, () => supabase.from('circle_members').delete().eq('circle_id', circle.id).eq('user_id', userId));
  const createInvite = () => run('invite', () => supabase.from('circle_invites').insert({ circle_id: circle.id }), loadInvites);
  const createGroupLink = () => run('group', () => supabase.from('circle_invites').insert({ circle_id: circle.id, max_uses: 25 }), loadInvites);
  const groupLink = invites?.find(i => i.max_uses !== null && i.use_count < (i.max_uses ?? 0));
  const revoke = (id: string) => run(id, () => supabase.from('circle_invites').update({ revoked_at: new Date().toISOString() }).eq('id', id), loadInvites);
  const del = () => run('delete', () => supabase.from('circles').delete().eq('id', circle.id), onClose);
  const setRole = (userId: string, role: 'member' | 'co_leader') => run('role' + userId, () => supabase.rpc('set_gang_role', { p_circle_id: circle.id, p_user_id: userId, p_role: role }));
  const makeLeader = (userId: string) => run('lead' + userId, () => supabase.rpc('transfer_gang', { p_circle_id: circle.id, p_user_id: userId }), onClose);
  const leaveGang = () => run('leave', () => supabase.rpc('leave_gang', { p_circle_id: circle.id }), onClose);
  const [confirmLead, setConfirmLead] = useState<string | null>(null);
  const next = [...circle.members].sort((a, b) => Number(b.role === 'co_leader') - Number(a.role === 'co_leader') || String(a.added_at).localeCompare(String(b.added_at)))[0];

  const share = async (code: string) => {
    const url = inviteUrl(code);
    const text = `Join my ${circle.name} gang on Motion`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Motion', text, url }); return; }
      await navigator.clipboard.writeText(url); setCopied(code); setTimeout(() => setCopied(null), 2000);
    } catch { /* user cancelled share sheet */ }
  };

  const daysLeft = (iso: string) => Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="circle-title">
        <div className="sheet-head">
          <div>
            <div className="sheet-step">Gang</div>
            <h2 className="sheet-title" id="circle-title">{circle.name}</h2>
          </div>
          <button className="btn quiet" onClick={onClose}>Done</button>
        </div>
        <div className="sheet-body">
          <label className="field">
            <span className="field-label">Name</span>
            <span style={{ display: 'flex', gap: 8 }}>
              <input className="input" value={name} onChange={e => setName(e.target.value)} maxLength={60} />
              <button className="btn secondary" onClick={rename} disabled={!name.trim() || name.trim() === circle.name || busy === 'rename'}>Save</button>
            </span>
          </label>

          <h3 className="eyebrow">Members · {circle.members.length}</h3>
          <div className="list">
            {circle.members.length === 0 && <div className="row" style={{ cursor: 'default' }}><span className="section-note" style={{ margin: 0 }}>No one yet. Send an invite link below.</span></div>}
            {circle.members.map(m => (
              <div key={m.user_id} className="row" style={{ cursor: 'default' }}>
                <Avatar name={m.profile?.display_name ?? '?'} size={32} />
                <span className="row-main">
                  <span className="row-title">{firstName(m.profile?.display_name)}</span>
                  <span className="row-sub" style={{ display: 'block' }}>
                    {m.role === 'co_leader' ? 'Co-leader' : 'Member'} ·{' '}
                    <button className="link-btn" onClick={() => setRole(m.user_id, m.role === 'co_leader' ? 'member' : 'co_leader')} disabled={busy === 'role' + m.user_id}>
                      {m.role === 'co_leader' ? 'Make member' : 'Make co-leader'}
                    </button>{' · '}
                    {confirmLead === m.user_id
                      ? <button className="link-btn" onClick={() => makeLeader(m.user_id)} disabled={busy === 'lead' + m.user_id}>Confirm: make leader</button>
                      : <button className="link-btn" onClick={() => setConfirmLead(m.user_id)}>Make leader</button>}
                  </span>
                </span>
                <button className="btn quiet" onClick={() => remove(m.user_id)} disabled={busy === m.user_id}
                  aria-label={`Remove ${firstName(m.profile?.display_name)} from ${circle.name}`}>
                  {busy === m.user_id ? 'Removing…' : 'Remove'}
                </button>
              </div>
            ))}
          </div>
          <p className="section-note" style={{ marginTop: 8 }}>Removing someone hides your current and future check-ins from them right away.</p>

          <h3 className="eyebrow">Invite links</h3>
          <p className="section-note">Each link works once, for 7 days. Whoever opens it signs in and joins {circle.name}.</p>
          {invites === null ? <div className="skeleton" style={{ height: 56 }} /> : invites.length > 0 && (
            <div className="list" style={{ marginBottom: 12 }}>
              {invites.map(i => (
                <div key={i.id} className="row" style={{ cursor: 'default' }}>
                  <span className="row-main">
                    <span className="row-title">{i.max_uses ? 'Group chat link' : 'Unused link'}</span>
                    <span className="row-sub" style={{ display: 'block' }}>{i.max_uses ? `${i.use_count} of ${i.max_uses} joined · ` : ''}Expires in {daysLeft(i.expires_at)} day{daysLeft(i.expires_at) === 1 ? '' : 's'}</span>
                  </span>
                  <button className="btn quiet" onClick={() => share(i.code)}>{copied === i.code ? 'Copied' : 'Share'}</button>
                  <button className="btn quiet" onClick={() => revoke(i.id)} disabled={busy === i.id}>Revoke</button>
                </div>
              ))}
            </div>
          )}
          <button className="btn secondary block" onClick={createInvite} disabled={busy === 'invite'}>
            {busy === 'invite' ? 'Creating…' : <><Icon name="link" /> Create invite link</>}
          </button>

          <h3 className="eyebrow">Group chat</h3>
          <p className="section-note">Post one link in your WhatsApp or iMessage group. Up to 25 people can join {circle.name} with it for 7 days. The chat only sees the link; what you share stays inside Motion.</p>
          {groupLink
            ? <ShareToChat text={`Join our ${circle.name} gang on Motion: ${inviteUrl(groupLink.code)}`} />
            : <button className="btn secondary block" onClick={createGroupLink} disabled={busy === 'group' || invites === null}>
                {busy === 'group' ? 'Creating…' : <><Icon name="users" /> Make a group chat link</>}
              </button>}

          <h3 className="eyebrow">Leave</h3>
          {next
            ? <><p className="section-note">Leave without deleting the gang. {firstName(next.profile?.display_name)} becomes leader, and hangs and invites stay.</p>
                <button className="btn secondary block" onClick={leaveGang} disabled={busy === 'leave'}>{busy === 'leave' ? 'Leaving…' : `Leave ${circle.name}`}</button></>
            : <p className="section-note">You're the only one here. Invite someone to hand the gang to, or delete it.</p>}

          <h3 className="eyebrow">Delete</h3>
          {!confirmDelete
            ? <button className="btn danger block" onClick={() => setConfirmDelete(true)}>Delete {circle.name}</button>
            : (<div className="card">
                <div className="card-why">Delete {circle.name}?</div>
                <div className="card-note">Members lose access to anything you shared with this gang. This can't be undone.</div>
                <div className="card-actions">
                  <button className="btn secondary" onClick={() => setConfirmDelete(false)}>Keep it</button>
                  <button className="btn danger block" onClick={del} disabled={busy === 'delete'}>{busy === 'delete' ? 'Deleting…' : 'Delete gang'}</button>
                </div>
              </div>)}
          {err && <div className="error" role="alert">{err}</div>}
        </div>
      </section>
    </>
  );
}
