import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import EventRoutes from './events/EventRoutes';

createRoot(document.getElementById('root')!).render(<StrictMode><EventRoutes><App /></EventRoutes></StrictMode>);
