import { useEffect, useSyncExternalStore } from 'react';
import { classes, useAppState } from '../shared.js';

export default function SessionGate({ children }) {
  const state = useAppState();
  const storage = SWBOT.studentStorage;
  const status = useSyncExternalStore(storage.subscribe, storage.getStatus, storage.getStatus);
  useEffect(() => {
    storage.initialize();
  }, [storage]);

  const { t } = SWBOT.i18n;
  const cls = classes();
  const blocked = status === 'loading' || status === 'offline';
  const retryable = ['offline', 'saveError', 'logoutError'].includes(status);
  const warning = retryable || ['conflict', 'expired', 'tooLarge'].includes(status);
  const show = blocked || (state.user && status !== 'ready' && status !== 'demo');
  return <>
    {show && <div className="flex flex-wrap items-center justify-center gap-3 p-3" role={warning ? 'alert' : 'status'}>
      <span>{t('sync.' + status)}</span>
      {retryable && <button type="button" className={cls.btnGhost} onClick={() => storage.retry()}>
        {t('sync.retry')}
      </button>}
    </div>}
    {!blocked && children}
  </>;
}
