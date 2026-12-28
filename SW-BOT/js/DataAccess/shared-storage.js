window.SWBOT = window.SWBOT || {};

(function () {
  let session = null;
  const reportFailure = () => SWBOT.ui?.toastMessage?.('storage.sharedError');

  async function request(path, method = 'GET', body) {
    const response = await fetch('/api/storage/' + path, {
      method,
      cache: 'no-store',
      redirect: 'error',
      credentials: 'same-origin',
      headers: {
        'X-SWBOT-Account': session.owner,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      const error = new Error('Shared storage request failed');
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  async function start(profile) {
    // No localStorage migration. In particular, never upload historical comments
    // or drafts left by a different user of the same computer.
    const current = {
      owner: encodeURIComponent(profile.username),
      admin: profile.role === 'admin',
      shared: null,
      analytics: { feedback: [], days: {} },
      writes: new Set(),
      busy: new Set(),
    };
    session = current;
    const reads = [request('shared')];
    if (current.admin) reads.push(request('feedback'));
    const [content, analytics] = await Promise.allSettled(reads);
    if (session !== current) return;
    if (content.status === 'fulfilled') current.shared = content.value;
    if (analytics?.status === 'fulfilled') current.analytics = analytics.value;
    if (!current.shared || analytics?.status === 'rejected') reportFailure();
  }

  function track(current, pending) {
    current.writes.add(pending);
    pending.finally(() => current.writes.delete(pending));
    return pending;
  }

  function read(kind, defaults) {
    if (!session?.shared) throw new Error('Shared storage unavailable');
    const record = session.shared[kind];
    return record ? structuredClone(record.items) : defaults();
  }

  function write(kind, items, result) {
    const current = session;
    const fail = { error: 'storage.sharedError' };
    if (!current?.admin || !current.shared || current.busy.has(kind)) return fail;
    current.busy.add(kind);
    const version = current.shared[kind]?.version ?? 0;
    return track(current, request('shared', 'PUT', { kind, version, items }).then(saved => {
      if (session !== current || saved.version !== version + 1) return fail;
      current.shared[kind] = { items, version: saved.version };
      SWBOT.bus.emit('data:changed', SWBOT.cache.get());
      return result;
    }).catch(error => error.status === 409 ? { error: 'storage.sharedConflict' } : fail).finally(() => current.busy.delete(kind)));
  }

  function post(event) {
    const current = session;
    if (!current) return false;
    track(current, request('feedback', 'POST', event).then(async () => {
      if (!current.admin || current !== session) return;
      current.analytics = await request('feedback');
      if (current === session) SWBOT.bus.emit('activity:changed');
    }).catch(() => {
      if (current === session) reportFailure();
    }));
    return true;
  }

  SWBOT.sharedStorage = {
    start,
    stop() {
      session = null;
    },
    async flush() {
      if (session) await Promise.allSettled([...session.writes]);
    },
    get active() {
      return session !== null;
    },
    read,
    write,
    post,
    analytics: () => session?.analytics,
  };
})();
