import { useEffect } from 'react';
import { TranslationContext, useAppState } from '../shared.js';

export default function TranslationService({ children }) {
  const state = useAppState();

  useEffect(() => {
    SWBOT.i18n.apply();
  }, [state.lang]);

  return (
    <TranslationContext.Provider value={SWBOT.i18n}>
      {children}
    </TranslationContext.Provider>
  );
}
