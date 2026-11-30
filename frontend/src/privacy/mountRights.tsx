import { createRoot } from 'react-dom/client';
import { RightsPage } from './RightsPage';
import { migrateCheckoutStorage } from '../checkout/model';
migrateCheckoutStorage();
createRoot(document.getElementById('privacy-root')!).render(<RightsPage />);
