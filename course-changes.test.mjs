import test from 'node:test';
import assert from 'node:assert/strict';
import { courseStore } from '../backend/course-changes.mjs';
import { editable, validCourse } from '../Components/services/courseEdit.mjs';
import { buildCurriculumIndex } from '../backend/curriculum-index.mjs';

const scope = { department: 'softwareEngineering', academicYear: '2026-2027' };
const programs = [scope, { ...scope, department: 'computerScience' }];
const catalog = [{ code: '12345', name: 'Base', lecturers: [], curricula: programs.map(program => ({
  ...program, name: 'Base', credits: 3, semester: 2, verificationStatus: 'verified-official',
})) }];
const base = { programs, catalog };
const before = editable(catalog[0], catalog[0].curricula[0]);
const meeting = { term: 'א', day: 'יום ראשון', start: '09:00', end: '11:00' };
const sections = [{ section: '-N12345,-N1,-N1,-N2,-N1', meetings: [meeting] }];
const build = rows => buildCurriculumIndex(rows, r => !r.adminEdited);
const now = () => Date.UTC(2026, 9, 1);

function fixture() {
  let document;
  const db = { collection: () => ({
    findOne: async () => document,
    updateOne: async (query, changes) => {
      if (query.version !== (document?.version ?? 0)) return {};
      document = structuredClone(changes.$set);
      return { matchedCount: 1 };
    },
  }) };
  return () => courseStore(db, base, build, now);
}

test('preview rejects stale, spoofed and ambiguous changes, including metadata and invalid times', async () => {
  const store = await fixture()();
  const revision = store.snapshot().revision;
  const after = { ...before, credits: 4, sections };
  assert.equal(await store.change({ before: null, after, revision }), 'conflict');
  assert.equal(await store.change({ before, after: { ...after, verificationStatus: 'verified-official' }, revision }), 'invalid');
  assert.equal(validCourse({ ...after, sections: [...sections, ...sections] }, programs), false);
  assert.equal(validCourse({ ...after, sections: [{ ...sections[0], meetings: [{ ...meeting, end: '05:00' }] }] }, programs), false);
  assert.equal(await store.change({ before, after, revision }), null);
  assert.equal(await store.change({ before, after: null, revision }), 'conflict');
  assert.equal(store.read().index.get('12345').size, 1);
  assert.equal(store.snapshot().catalog[0].curricula[1].credits, 3);
  assert.equal(store.snapshot().catalog[0].curricula[0].adminSections[0].meetings[0].start, '09:00');
});

test('refresh merges only modified fields and leaves last good index intact on failure', async () => {
  const store = await fixture()();
  const after = { ...before, credits: 5 };
  await store.change({ before, after, revision: store.snapshot().revision });
  const fresh = structuredClone(base);
  fresh.catalog[0].curricula[0].semester = 5;
  await store.refresh(async () => fresh);
  const row = store.snapshot().catalog[0].curricula[0];
  assert.equal(row.credits, 5);
  assert.equal(row.semester, 5);
  const last = store.read();
  await assert.rejects(store.refresh(async () => ({ catalog: [] })));
  assert.equal(store.read(), last);
});

test('creation, restart and scoped deletion survive subsequent imports', async () => {
  const start = fixture();
  const store = await start();
  const after = { ...before, code: '55555', name: 'Added' };
  assert.equal(await store.change({ before: null, after, revision: store.snapshot().revision }), null);
  const other = await start();
  assert.equal(other.snapshot().catalog[1].name, 'Added');
  assert.equal(await other.change({ before, after: null, revision: other.snapshot().revision }), null);
  await other.refresh(async () => base);
  assert.equal(other.snapshot().catalog[0].curricula.length, 1);
  assert.equal(other.snapshot().catalog[0].curricula[0].department, 'computerScience');
  assert.equal(await other.change({ before: after, after: null, revision: other.snapshot().revision }), null);
  assert.equal((await start()).snapshot().catalog.length, 1);
});

test('only a current server-side admin session can publish the reviewed changes', async t => {
  const { createApplication } = await import('../backend/server.mjs');
  const { once } = await import('node:events');
  const { randomBytes } = await import('node:crypto');
  let role = 'student';
  const db = { collection: name => ({
    findOne: async () => {
      if (name === 'sessions') return { username: 'fixture', role };
      if (name === 'accounts') return { _id: 'fixture', role };
      return null;
    },
    updateOne: async () => ({ upsertedCount: 1 }),
  }) };
  const app = await createApplication({ db, catalog, now });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => app.close());
  const origin = 'http://127.0.0.1:' + app.address().port;
  const { revision } = await (await fetch(origin + '/api/catalog')).json();
  const cookie = 'swbot_sid=' + randomBytes(32).toString('hex');
  const change = (session, site = origin) => fetch(origin + '/api/admin/course', {
    method: 'POST',
    headers: { cookie: session, origin: site, 'Content-Type': 'application/json' },
    body: JSON.stringify({ revision, before, after: { ...before, credits: 7 } }),
  });
  assert.equal((await change('')).status, 401);
  assert.equal((await change(cookie)).status, 403);
  role = 'admin';
  assert.equal((await change(cookie, 'https://invalid.example')).status, 403);
  assert.equal((await change(cookie)).status, 200);
  assert.equal((await change(cookie)).status, 409);
});
