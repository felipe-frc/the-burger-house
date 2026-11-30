import { createRoot } from 'react-dom/client';
import App from './App';
import { beginCartVisit } from './checkout/model';
import './index.css';
import './styles/design-system.css';
import './styles/button-standard.css';

beginCartVisit();
createRoot(document.getElementById('root')!).render(<App />);
