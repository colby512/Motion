// Small shared UI pieces: line icons, tinted avatars, countdown ring, toast.
import type { ReactNode } from 'react';
import { initials } from './supabase';

type IconName = 'clock' | 'users' | 'share' | 'check' | 'plus' | 'x' | 'logout' | 'pin' | 'hand' | 'link' | 'bolt' | 'chevron';
const PATHS: Record<IconName, ReactNode> = {
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.5.9 2.6 2.6 3 5.2" /></>,
  share: <><path d="M12 15V3" /><path d="m7 8 5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 16l-4-4 4-4M6 12h10" /></>,
  pin: <><path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  hand: <><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12" /><path d="M11 11V4.5a1.5 1.5 0 0 1 3 0V12" /><path d="M14 11.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5A6.5 6.5 0 0 1 4 16.4L3.2 13a1.5 1.5 0 0 1 2.6-1.3L8 14" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />,
  chevron: <path d="m9 6 6 6-6 6" />,
};
export function Icon({ name, size = 18, label }: { name: IconName; size?: number; label?: string }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}
      strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {PATHS[name]}
    </svg>
  );
}

// Stable tint per name: six token pairs, all AA (see index.css).
export function tintOf(seed: string) {
  let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 6) + 1;
}
export function Avatar({ name, size = 36, square = false }: { name: string; size?: number; square?: boolean }) {
  const t = tintOf(name);
  return (
    <span className="avatar" aria-hidden style={{ width: size, height: size, borderRadius: square ? 'var(--r-md)' : '50%',
      background: `var(--tint-${t}-bg)`, color: `var(--tint-${t}-fg)`, fontSize: size < 32 ? 11 : 13 }}>
      {initials(name)}
    </span>
  );
}

// Countdown ring: fills with the time left out of the total.
export function Ring({ left, total, children }: { left: number; total: number; children: ReactNode }) {
  const r = 26, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, total ? left / total : 0));
  return (
    <span className="ring">
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" stroke="var(--line)" strokeWidth="5" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={f < 0.15 ? 'var(--danger)' : 'var(--accent)'} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - f)} transform="rotate(-90 32 32)" style={{ transition: 'stroke-dashoffset 1s linear' }} />
      </svg>
      <span className="ring-label">{children}</span>
    </span>
  );
}

export function Toast({ text }: { text: string | null }) {
  return (
    <div className={`toast ${text ? 'show' : ''}`} role="status" aria-live="polite">
      {text && <><Icon name="check" size={18} /> {text}</>}
    </div>
  );
}
