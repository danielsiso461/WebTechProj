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
const { default: Editor } = await import('../Components/Administration/CourseEditor.jsx');
const { editable, validCourse } = await import('../Components/services/courseEdit.mjs');

test('all scoped snapshots can be edited, including groups with no part number', () => {
  for (const course of SWBOT.CATALOG) {
    for (const record of course.curricula) {
      const row = editable(course, record);
      assert.ok(validCourse(row, SWBOT.ACADEMIC_PROGRAMS));
      const total = ['א','ב','קיץ'].flatMap(term =>
        SWBOT.api.timedSections(course.code, record.department, record.academicYear, term));
      assert.equal(row.sections.length, total.length);
    }
  }
});

test('create and edit forms render in all languages with a confirmation dialog', () => {
  const course = SWBOT.CATALOG.find(c => c.publicListing?.sections.length);
  for (const lang of ['he','ar','en']) {
    SWBOT.cache.get().lang = lang;
    for (const initial of [null, editable(course, course.curricula[0])]) {
      const html = renderToStaticMarkup(createElement(Editor, { initial }));
      assert.match(html, /<dialog/);
      assert.match(html, /<form/);
      if (initial) assert.match(html, /type="time"/);
    }
  }
});
