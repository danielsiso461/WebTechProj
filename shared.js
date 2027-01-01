import { createContext, useContext, useEffect, useReducer, useRef, useState } from 'react';

export const ApiContext = createContext(null);
export const CacheContext = createContext(null);
export const TranslationContext = createContext(null);

const APP_EVENTS = ['data:changed', 'grades:changed', 'language:changed', 'auth:changed', 'activity:changed'];

export function useAppState() {
  const snapshot = useContext(CacheContext);
  return snapshot.state;
}

// Only OfflineCache subscribes. The cache mutates in place, so each event
// must produce a fresh context wrapper for consumers to see the change.
export function useCacheSnapshot() {
  const [, refresh] = useReducer((version) => version + 1, 0);

  useEffect(() => {
    // The legacy domain services still publish changes through this event bus.
    const unsubscribe = APP_EVENTS.map((event) => SWBOT.bus.on(event, refresh));
    return () => unsubscribe.forEach((removeListener) => removeListener());
  }, []);

  return { state: SWBOT.cache.get() };
}

export function useAppRoute(state, setNavigationOpen) {
  const [requested, setRequested] = useState(() => location.hash.replace(/^#\/?/, ''));
  const previous = useRef(null);
  const profile = state.user;
  const knownRoutes = [
    'login', 'register', 'home', 'courses', 'schedule', 'grades', 'announcements', 'resources', 'profile', 'chat',
    'admin', 'admin/announcements', 'admin/faq', 'admin/forms', 'admin/academic', 'admin/feedback',
    'admin/analytics', 'admin/reports',
  ];
  const fallback = profile?.role === 'admin' ? 'admin' : profile ? 'home' : 'login';
  const route = knownRoutes.includes(requested) && SWBOT.user.Auth.canAccess(requested) ? requested : fallback;

  useEffect(() => {
    const onHashChange = () => setRequested(location.hash.replace(/^#\/?/, ''));
    window.addEventListener('hashchange', onHashChange);
    if (!location.hash || route !== requested) {
      history.replaceState(history.state, '', `#/${route}`);
      setRequested(route);
    }
    if (previous.current !== null && previous.current !== route) {
      setNavigationOpen(false);
      document.getElementById('view')?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    previous.current = route;
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [requested, route, setNavigationOpen]);

  return route;
}

export function useSessionBody(profile) {
  useEffect(() => {
    document.body.classList.toggle('has-session', Boolean(profile));
  }, [profile]);
}

export function useEscapeToClose(open, setOpen) {
  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => {
      const sidebar = document.getElementById('sidebar');
      const toggle = document.getElementById('nav-toggle');
      if (event.key !== 'Escape' || !sidebar?.classList.contains('is-open') ||
        (event.target !== toggle && !sidebar.contains(event.target))) return;
      setOpen(false);
      toggle?.focus();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open, setOpen]);
}

export function classes() {
  return SWBOT.ui.cls;
}
