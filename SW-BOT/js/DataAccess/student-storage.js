window.SWBOT = window.SWBOT || {};

(function () {
  const listeners = new Set();
  let status = 'loading';
  let enabled = false;
  let initialization = null;
  let session = null;
  let closing = null;

  function notify(next) {
    if (next === status) return;
    status = next;
    for (const listener of listeners) listener();
  }

  async function request(path, method = 'GET', body) {
    const response = await fetch('/api/' + path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });
    const value = await response.json();
    if (!response.ok) {
      const error = new Error('Account request failed');
      error.status = response.status;
      if (/^auth\.error\.[a-zA-Z]+$/.test(value?.error)) error.key = value.error;
      throw error;
    }
    if (!value || typeof value !== 'object') throw new Error('Invalid account response');
    return value;
  }

  function authError(error) {
    return { error: error.key || 'auth.error.unavailable' };
  }

  function snapshot() {
    const { scheduleCourses, gradeCourses, chat, topicFeedback } = SWBOT.cache.get();
    // Persist the local reply if a network call is interrupted. Reopening the
    // conversation must never replay a Gemini request or lock the composer.
    return JSON.stringify({
      academics: SWBOT.user.Auth.academics(),
      scheduleCourses,
      gradeCourses,
      chat: chat.map(message => message.pending ? { ...message, pending: false, aiUnavailable: true } : message),
      topicFeedback,
    });
  }

  async function save(owner) {
    while (owner === session && owner.saved !== owner.latest) {
      const sending = owner.latest;
      notify('saving');
      try {
        const result = await request('data', 'PUT', {
          username: owner.username,
          revision: owner.revision,
          data: JSON.parse(sending),
        });
        if (owner !== session) return;
        if (!Number.isSafeInteger(result.revision) || result.revision <= owner.revision) {
          throw new Error('Missing save acknowledgement');
        }
        owner.revision = result.revision;
        owner.saved = sending;
      } catch (error) {
        if (owner !== session) return;
        owner.failure = error.status === 409 ? 'conflict' :
          error.status === 401 || error.status === 403 ? 'expired' :
          error.status === 413 ? 'tooLarge' : 'saveError';
        notify(owner.failure);
        return;
      }
    }
    if (owner === session) notify('saved');
  }

  function flush() {
    const owner = session;
    if (!owner || owner.failure || owner.saved === owner.latest) return owner?.writing;
    // Serialize revisions, coalescing edits made during a write. A later
    // account can never inherit the old user's revision or pending payload.
    if (!owner.writing) {
      owner.writing = save(owner).finally(() => {
        owner.writing = null;
        if (owner === session && !owner.failure && owner.saved !== owner.latest) return flush();
      });
    }
    return owner.writing;
  }

  function changed() {
    if (!session || SWBOT.user.Auth.currentUser()?.username !== session.username) return;
    const serialized = snapshot();
    if (serialized === session.latest) return;
    session.latest = serialized;
    if (session.failure === 'tooLarge') session.failure = null;
    flush();
  }

  async function restore({ user, data = {}, revision }) {
    if (!user?.username || !['student', 'admin'].includes(user.role) ||
        !Number.isSafeInteger(revision) || revision < 0) throw new Error('Incomplete account session');
    await SWBOT.sharedStorage?.start(user);
    SWBOT.user.Auth.restoreSession(user, data.academics);
    SWBOT.cache.restorePersonal(data);
    const saved = snapshot();
    session = { username: user.username, revision, latest: saved, saved };
    notify('ready');
    SWBOT.bus.emit('data:changed', SWBOT.cache.get());
  }

  async function boot() {
    notify('loading');
    try {
      const result = await request('session');
      if (result.enabled === false) {
        notify('demo');
        return;
      }
      if (result.enabled !== true || !Object.hasOwn(result, 'user')) throw new Error('Missing session mode');
      enabled = true;
      if (result.user === null) notify('ready');
      else await restore(result);
    } catch {
      // A temporary outage must not silently send users to demo accounts.
      notify('offline');
    }
  }

  async function signOut(owner) {
    await flush();
    if (owner !== session) return;
    if (owner.latest !== owner.saved && !window.confirm(SWBOT.i18n.t('sync.discard'))) return;
    try {
      await SWBOT.sharedStorage?.flush();
      await request('logout', 'POST', { username: owner.username });
    } catch (error) {
      if (error.status !== 401 && error.status !== 403) {
        notify('logoutError');
        return;
      }
    }
    if (owner !== session) return;
    session = null;
    SWBOT.sharedStorage?.stop();
    SWBOT.user.Auth.restoreSession(null);
    notify('ready');
  }

  SWBOT.studentStorage = {
    get enabled() {
      return enabled;
    },
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    initialize() {
      initialization ??= boot();
      return initialization;
    },
    retry() {
      if (status === 'offline') {
        initialization = boot();
        return initialization;
      }
      if (status === 'logoutError') return this.logout();
      if (session?.failure === 'saveError') {
        session.failure = null;
        return flush();
      }
    },
    async register(fields) {
      try {
        const { username } = await request('register', 'POST', fields);
        if (!username) throw new Error('Missing registration acknowledgement');
        return { username };
      } catch (error) {
        return authError(error);
      }
    },
    async login(username, password) {
      try {
        const result = await request('login', 'POST', { username, password });
        await restore(result);
        return { profile: SWBOT.user.Auth.currentUser() };
      } catch (error) {
        return authError(error);
      }
    },
    async updateProfile({ name, studentId, semester, year }) {
      const owner = session;
      if (!owner) return { error: 'auth.error.denied' };
      try {
        const { user } = await request('profile', 'PUT', { username: owner.username, name, studentId, semester, year });
        if (owner !== session || user?.username !== owner.username) return { error: 'auth.error.denied' };
        SWBOT.user.Auth.restoreProfile(user);
        return { profile: user };
      } catch (error) {
        return authError(error);
      }
    },
    logout() {
      if (!session) return;
      closing ??= signOut(session).finally(() => { closing = null; });
      return closing;
    },
    flush,
  };

  SWBOT.bus.on('data:changed', changed);
  SWBOT.bus.on('grades:changed', changed);
  window.addEventListener?.('beforeunload', event => {
    if (!session || session.latest === session.saved) return;
    event.preventDefault();
    event.returnValue = true;
  });
})();
