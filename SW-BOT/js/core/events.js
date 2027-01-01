window.SWBOT = window.SWBOT || {};

(function () {
  const listeners = {};
  SWBOT.bus = {
    on(evt, fn) {
      (listeners[evt] = listeners[evt] || []).push(fn);
      return () => {
        const callbacks = listeners[evt];
        if (!callbacks) return;
        const index = callbacks.indexOf(fn);
        if (index !== -1) callbacks.splice(index, 1);
      };
    },
    emit(evt, payload) {
      (listeners[evt] || []).forEach((fn) => fn(payload));
    },
  };
})();
