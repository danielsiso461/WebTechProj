import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { createApplication } from '../backend/server.mjs';

// Isolate HTTP/session behavior from deployment-specific MongoDB availability.
// This double accepts only the collection operations used by the account API.
function memoryDb() {
  const accounts = new Map();
  const sessions = new Map();
  function collection(name) {
    const rows = name === 'accounts' ? accounts : sessions;
    const lookup = query => {
      const row = rows.get(query._id);
      if (!row) return null;
      const matches = Object.entries(query).every(([key, value]) =>
        key === 'expiresAt' ? row[key] > value.$gt : row[key] === value);
      return matches ? row : null;
    };
    return {
      async findOne(query) {
        return structuredClone(lookup(query));
      },
      async insertOne(row) {
        if (rows.has(row._id)) throw Object.assign(new Error('duplicate'), { code: 11000 });
        rows.set(row._id, structuredClone(row));
      },
      async updateOne(query, op) {
        const row = lookup(query);
        if (!row) return { matchedCount: 0 };
        Object.assign(row, structuredClone(op.$set));
        if (op.$inc) row.revision += op.$inc.revision;
        return { matchedCount: 1 };
      },
      async deleteOne(query) {
        rows.delete(query._id);
      },
    };
  }
  return { collection, accounts, sessions };
}

async function fixture(t, db = memoryDb()) {
  let time = Date.now();
  const app = await createApplication({ catalog: [], db, now: () => time });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise(resolve => app.close(resolve)));
  const base = 'http://127.0.0.1:' + app.address().port;
  const request = (path, body, cookie = '', headers = {}) => fetch(base + '/api/' + path, {
    method: !body ? 'GET' : ['data', 'profile'].includes(path) ? 'PUT' : 'POST',
    body: body ? JSON.stringify(body) : undefined,
    headers: { 'Content-Type': 'application/json', cookie, ...headers },
  });
  const password = randomBytes(24).toString('hex');
  const student = {
    username: 'learner1', password, name: 'Example', studentId: '١٢٣',
    department: 'softwareEngineering', year: 1, semester: 1,
  };
  async function login(username = student.username) {
    const registered = await request('register', { ...student, username });
    assert.equal(registered.status, 201);
    const response = await request('login', { username, password });
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie');
    assert.ok(cookie.includes('HttpOnly') && cookie.includes('SameSite=Strict'));
    const body = await response.json();
    assert.equal(body.user.role, 'student');
    assert.equal(body.user.studentId, '123');
    assert.equal(body.revision, 0);
    assert.ok(!JSON.stringify(body).includes(password));
    assert.ok(!('salt' in body.user) && !('passwordHash' in body.user));
    return cookie.split(';')[0];
  }
  return { db, request, student, login, expire() { time += 9 * 3600_000; } };
}

test('unconfigured storage keeps demo mode explicit and unavailable storage fails closed', async t => {
  const demo = await fixture(t, null);
  assert.deepEqual(await (await demo.request('session')).json(), { enabled: false, user: null });
  assert.equal((await demo.request('register', demo.student)).status, 503);
  const offline = await fixture(t, { collection() { throw new Error('connection details'); } });
  const failure = await offline.request('session');
  assert.equal(failure.status, 503);
  assert.deepEqual(await failure.json(), { error: 'storage-unavailable' });
});

test('authentication rejects role escalation, cross-origin writes and unsafe payloads', async t => {
  const { request, student, login, db } = await fixture(t);
  assert.equal((await request('register', { ...student, role: 'admin' })).status, 400);
  assert.equal((await request('register', { ...student, username: 'ADMIN' })).status, 400);
  assert.equal((await request('register', student, '', { Origin: 'https://invalid.example' })).status, 403);
  assert.equal((await request('register', student, '', { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await request('data', { data: 'x'.repeat(1024 * 1024) })).status, 413);
  assert.equal((await request('data', {})).status, 401);
  const cookie = await login();
  const { username } = student;
  assert.ok(!JSON.stringify(db.accounts.get(username)).includes(student.password));
  assert.ok(!db.sessions.has(cookie.split('=')[1]));
  assert.equal((await request('register', student)).status, 409);
  assert.equal((await request('login', { username, password: randomBytes(24).toString('hex') })).status, 401);
  for (const data of [
    { role: 'admin' },
    { chat: [{ role: 'user', $set: {} }] },
    { chat: [{ role: 'bot', nested: JSON.parse('{"__proto__":true}') }] },
    { chat: [{ role: 'user', 'name.field': 'test' }] },
    { gradeCourses: { 'unexpected': {} } },
    { gradeCourses: { '11004': { grade: 101 } } },
    { scheduleCourses: { '11004': { groupIds: [false] } } },
    { scheduleCourses: { '11004': { manualMeetings: [{ day: 7, start: 23, end: 1 }] } } },
    { academics: { progress: {}, preferences: { credits: 120, interest: '', curriculumYear: '' } } },
  ]) {
    assert.equal((await request('data', { data, username, revision: 0 }, cookie)).status, 400);
  }
  assert.equal((await request('profile', { username, role: 'admin' }, cookie)).status, 400);
  db.accounts.get(username).role = 'admin';
  assert.equal((await (await request('session', null, cookie)).json()).user, null);
});

test('personal snapshots use atomic revisions, isolated accounts, explicit logout and hard expiry', async t => {
  const { request, login, student, expire } = await fixture(t);
  const cookie = await login();
  const other = await login('learner2');
  const { username, department } = student;
  const profile = { username, studentId: '123', year: 2, semester: 3, name: 'Updated' };
  assert.equal((await request('profile', profile, other)).status, 403);
  assert.equal((await request('profile', profile, cookie)).status, 200);
  const data = {
    academics: { progress: { '11004': 'failed' }, preferences: { credits: 20, interest: '', curriculumYear: '2026-2027' } },
    gradeCourses: { '11004': { grade: 42 } },
    scheduleCourses: { '11006': {
      curriculumScope: { department, academicYear: '2026-2027' },
      groupIds: ['-N11006,-N1,-N1,-N271200112,-N'],
    } },
    chat: [{ role: 'user', text: 'Test' }],
    topicFeedback: { through: 0, ratings: [] },
  };
  const update = { username, revision: 0, data };
  assert.equal((await request('data', update, other)).status, 403);
  const racing = await Promise.all([request('data', update, cookie), request('data', update, cookie)]);
  assert.deepEqual(racing.map(response => response.status).sort(), [200, 409]);
  const session = async value => (await request('session', null, value)).json();
  const saved = await session(cookie);
  assert.equal(saved.revision, 1);
  assert.equal(saved.user.name, profile.name);
  assert.deepEqual(saved.data, data);
  assert.deepEqual((await session(other)).data, {});
  assert.equal((await request('logout', { username }, cookie)).status, 200);
  assert.equal((await session(cookie)).user, null);
  const next = await request('login', { username, password: student.password });
  assert.deepEqual((await next.json()).data, data);
  expire();
  assert.equal((await session(other)).user, null);
});
