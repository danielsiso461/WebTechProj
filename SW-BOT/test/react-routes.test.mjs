import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Render the production component tree without a browser, network or persistent storage.
registerHooks({
  load(url, context, next) {
    if (!url.endsWith('.jsx')) return next(url, context);
    const source = transformSync(readFileSync(new URL(url), 'utf8'), {
      loader: 'jsx', jsx: 'automatic', format: 'esm',
    }).code;
    return { format: 'module', shortCircuit: true, source };
  },
});
globalThis.window = globalThis;
globalThis.location = { hash: '' };
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem() {} } });
await import('../Components/domainServices.js');
const { default: App } = await import('../Components/App.jsx');
const { default: Api } = await import('../Components/DataAccess/APIClient.jsx');
const { default: Translation } = await import('../Components/Localization/TranslationService.jsx');

const screens = {
  guest: ['login', 'register'],
  student: ['home', 'courses', 'schedule', 'grades', 'announcements', 'resources', 'profile', 'chat'],
  admin: ['admin', 'admin/academic', 'admin/reports', 'admin/analytics', 'admin/feedback',
    'admin/announcements', 'admin/faq', 'admin/forms', 'profile', 'chat'],
};
for (const [role, routes] of Object.entries(screens)) {
  for (const route of routes) {
    test('renders ' + role + ' /' + route + ' in all interface languages', () => {
      const state = SWBOT.cache.get();
      const profile = role === 'guest' ? null : {
        role, username: 'fixture', name: 'Fixture', department: 'softwareEngineering', year: 1, semester: 1,
      };
      // Access control is covered separately. These fixtures isolate render failures.
      SWBOT.user.Auth.currentUser = () => profile;
      SWBOT.user.Auth.canAccess = path => !path.startsWith('admin') || role === 'admin';
      location.hash = '#/' + route;
      for (const lang of ['he', 'ar', 'en']) {
        state.lang = lang;
        const html = renderToStaticMarkup(createElement(Api, null, createElement(Translation, null, createElement(App))));
        assert.ok(html.includes('data-route="' + route + '"'));
        assert.match(html, /<main[^>]*>[^]+?<\/main>/);
      }
    });
  }
}

test('the session gate blocks the application before the server confirms session mode', async () => {
  const { default: Gate } = await import('../Components/DataAccess/SessionGate.jsx');
  const pending = createElement(Gate, null, createElement('main', null, 'private-data'));
  const html = renderToStaticMarkup(createElement(Api, null, createElement(Translation, null, pending)));
  assert.doesNotMatch(html, /private-data/);
  assert.match(html, /role="status"/);
});
