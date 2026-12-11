import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '../supabase';
import PlannedHangs from './PlannedHangs';
import PublicRsvp from './PublicRsvp';
import './events.css';

function SignedInHangs() {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <main className="app events">
      <header className="topbar">
        <h1 className="brand">Planned hangs</h1>
        <a className="btn quiet" href="/">Home</a>
      </header>
      {userId === undefined ? <div className="skeleton" role="status" aria-label="Loading" /> :
        userId === null ? <p className="empty">Sign in on Home to plan a hang with your circle.</p> :
          <PlannedHangs key={userId} userId={userId} />}
    </main>
  );
}

export default function EventRoutes({ children }: { children: ReactNode }) {
  const path = window.location.pathname;
  if (path === '/events') return <SignedInHangs />;
  if (path.startsWith('/e/')) return <PublicRsvp token={path.slice(3)} />;
  return children;
}
