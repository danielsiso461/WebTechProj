import { useEffect, useRef, useState } from 'react';
import { useAppState } from './shared.js';

export default function Toast() {
  const state = useAppState();
  const [notice, setNotice] = useState(null);
  const timer = useRef(null);

  useEffect(() => {
    const unsubscribeToast = SWBOT.bus.on('toast', (next) => {
      clearTimeout(timer.current);
      setNotice({ ...next, visible: true });
      timer.current = setTimeout(() => {
        setNotice((current) => current ? { ...current, visible: false, key: undefined } : current);
      }, 2600);
    });
    const unsubscribeAuth = SWBOT.bus.on('auth:changed', () => {
      clearTimeout(timer.current);
      setNotice(null);
    });
    return () => {
      unsubscribeToast();
      unsubscribeAuth();
      clearTimeout(timer.current);
    };
  }, []);

  if (!notice) return null;
  const text = notice.key ? SWBOT.i18n.t(notice.key, notice.params) : notice.message;
  return <div id="toast" role="status" style={{ opacity: notice.visible ? '1' : '0' }}>{text}</div>;
}
