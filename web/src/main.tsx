import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import Landing from './Landing';
import EventRoutes from './events/EventRoutes';
import Discovery from './discovery/Discovery';
import './discovery/discovery.css';
import GamePage from './games/GamePage';

const path = window.location.pathname.replace(/\/$/, '');
createRoot(document.getElementById('root')!).render(
  <StrictMode>{path === '/welcome' ? <Landing /> : path === '/discover' ? <Discovery /> : path.startsWith('/g/') ? <GamePage code={path.slice(3)} /> : <EventRoutes><App /></EventRoutes>}</StrictMode>,
);
