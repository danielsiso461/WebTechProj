import { useEffect } from 'react';
import { loadCatalog } from '../services/catalogService.js';
import { ApiContext } from '../shared.js';
import OfflineCache from './OfflineCache.jsx';

export default function APIClient({ children }) {
  useEffect(() => {
    loadCatalog();
    window.addEventListener('focus', loadCatalog);
    return () => window.removeEventListener('focus', loadCatalog);
  }, []);
  return (
    <ApiContext.Provider value={SWBOT.api}>
      <OfflineCache>
        {children}
      </OfflineCache>
    </ApiContext.Provider>
  );
}
