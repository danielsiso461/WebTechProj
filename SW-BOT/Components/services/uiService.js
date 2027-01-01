const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

SWBOT.ui = {
  cls: {
    h1: 'ui-title',
    h2: 'ui-heading',
    card: 'ui-surface',
    input: 'ui-input',
    btn: 'ui-button ui-button-primary',
    btnGhost: 'ui-button ui-button-secondary',
    muted: 'ui-muted',
  },
  esc(value) {
    return String(value).replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
  },
  toastMessage(key, params) {
    SWBOT.bus.emit('toast', { key, params });
  },
  toast(message) {
    SWBOT.bus.emit('toast', { message: String(message) });
  },
};
