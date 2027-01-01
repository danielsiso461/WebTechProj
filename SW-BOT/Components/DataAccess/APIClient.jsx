import { ApiContext, useAppState } from '../shared.js';
import OfflineCache from './OfflineCache.jsx';

export default function APIClient({ children }) {
  const state = useAppState();
  return (
    <ApiContext.Provider value={SWBOT.api}>
      <OfflineCache>
        {children}
      </OfflineCache>
    </ApiContext.Provider>
  );
}
