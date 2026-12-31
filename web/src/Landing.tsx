// Public landing page at /welcome. Static copy only: no data, no sign-in.
import { Icon } from './ui';

const STEPS: { icon: 'pin' | 'users' | 'clock'; title: string; body: string }[] = [
  { icon: 'pin', title: 'Pick a spot you’re already at', body: 'Spots are names you save, like “Pickleball courts”. No GPS, no maps, no location history.' },
  { icon: 'users', title: 'Choose who sees it', body: 'Pick one or more gangs. Nothing is preselected, and everyone else sees nothing.' },
  { icon: 'clock', title: 'It ends on its own', body: '“Here 45 min, need a fourth.” When time runs out or you stop sharing, it’s gone.' },
];

export default function Landing() {
  return (
    <main className="app landing">
      <header className="topbar">
        <div className="brand">Motion</div>
        <a className="btn quiet" href="/">Open the app <Icon name="chevron" size={16} /></a>
      </header>

      <section className="landing-hero">
        <h1>I’m already here. Come join.</h1>
        <p className="lede">Motion turns being out into real hangouts. Tell the right friends where you are and why to come, for as long as you’re there.</p>
        <a className="btn primary big block" href="/"><Icon name="bolt" size={20} /> Try the demo</a>
        <p className="foot-note">Demo accounts with fake data. No download, no location permission.</p>
      </section>

      <h2 className="eyebrow">How it works</h2>
      <ol className="list landing-steps">
        {STEPS.map(s => (
          <li key={s.title} className="row" style={{ cursor: 'default', alignItems: 'flex-start' }}>
            <span className="landing-icon"><Icon name={s.icon} size={20} /></span>
            <span className="row-main">
              <span className="row-title">{s.title}</span>
              <span className="row-sub" style={{ display: 'block' }}>{s.body}</span>
            </span>
          </li>
        ))}
      </ol>

      <h2 className="eyebrow">Private by design</h2>
      <div className="card">
        <ul className="landing-points">
          <li><Icon name="check" /> Every rule is enforced in the database, not the app, and checked by scripted tests.</li>
          <li><Icon name="check" /> Check-ins are private to the gangs you pick. A game link is off until you make one, and it hides the place until someone takes a spot.</li>
          <li><Icon name="check" /> No continuous location, no whereabouts history, no data selling.</li>
        </ul>
      </div>

      <p className="foot-note">Built for Supabase Builder Day with Supabase Auth, Postgres row-level security and Realtime, hosted on Vercel.</p>
    </main>
  );
}
