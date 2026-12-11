import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import Landing from './Landing';
import EventRoutes from './events/EventRoutes';

const isLanding = window.location.pathname.replace(/\/$/, '') === '/welcome';
createRoot(document.getElementById('root')!).render(
  <StrictMode>{isLanding ? <Landing /> : <EventRoutes><App /></EventRoutes>}</StrictMode>,
);
