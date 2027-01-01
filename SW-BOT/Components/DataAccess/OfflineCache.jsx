import { CacheContext, useAppState } from '../shared.js';

export default function OfflineCache({ children }) {
  const state = useAppState();
  return <CacheContext.Provider value={state}>{children}</CacheContext.Provider>;
}
