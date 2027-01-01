export function nextQuarter(at) {
  const due = new Date(at);
  const day = due.getUTCDate();
  due.setUTCDate(1);
  due.setUTCMonth(due.getUTCMonth() + 3);
  const end = new Date(due);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  due.setUTCDate(Math.min(day, end.getUTCDate()));
  return due.getTime();
}

export function startQuarterly({ refresh, last, now = Date.now }) {
  let due = nextQuarter(last);
  if (!Number.isFinite(due)) due = 0;
  let active = false;
  const controller = new AbortController();
  async function check() {
    if (active || now() < due || controller.signal.aborted) return;
    active = true;
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45 * 60_000)]);
      await refresh('all', true, { signal, includeTimetable: true });
      due = nextQuarter(now());
    } catch {
      due = now() + 86400000;
      if (!controller.signal.aborted) console.warn('Quarterly catalog refresh failed. Retrying in 24 hours.');
    } finally {
      active = false;
    }
  }
  const timer = setInterval(check, 3600000);
  timer.unref();
  void check();
  return () => {
    controller.abort();
    clearInterval(timer);
  };
}
