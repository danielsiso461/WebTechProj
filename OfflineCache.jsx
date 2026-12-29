import { CacheContext, useCacheSnapshot } from '../shared.js';

export default function OfflineCache({ children }) {
  const snapshot = useCacheSnapshot();
  return <CacheContext.Provider value={snapshot}>{children}</CacheContext.Provider>;
}
