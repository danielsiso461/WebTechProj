import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function runtime(handle) {
  const persisted = [];
  const context = vm.createContext({
    AbortSignal,
    localStorage: { getItem: () => null, setItem: (key, value) => persisted.push(value) },
    fetch: async (url, options) => {
      assert.equal(options.credentials, 'same-origin');
      assert.equal(options.redirect, 'error');
      return handle(url, options.body ? JSON.parse(options.body) : null, options.method);
    },
    confirm: () => false,
  });
  context.window = context;
  for (const file of ['core/events', 'DataAccess/offlineCache', 'UserManagement/auth-service', 'DataAccess/student-storage']) {
    const url = new URL('../js/' + file + '.js', import.meta.url);
    vm.runInContext(readFileSync(url, 'utf8'), context);
  }
  context.SWBOT.i18n = { t: key => key };
  const { cache, user, studentStorage } = context.SWBOT;
  return { cache, auth: user.Auth, storage: studentStorage, persisted };
}

const user = {
  role: 'student', username: 'fixture', studentId: '123456', department: 'softwareEngineering',
  name: 'Test profile', year: 1, semester: 2,
};
const session = { enabled: true, user, revision: 0, data: {} };

test('account startup requires explicit demo mode and coalesces strict-mode mounting', async () => {
  let calls = 0;
  const { storage } = runtime(() => {
    calls += 1;
    if (calls === 1) return Response.json({}, { status: 503 });
    return Response.json({ enabled: false });
  });
  await Promise.all([storage.initialize(), storage.initialize()]);
  assert.equal(calls, 1);
  assert.equal(storage.getStatus(), 'offline');
  await storage.retry();
  assert.equal(storage.getStatus(), 'demo');
  assert.equal(storage.enabled, false);
});

test('resumes grades, progress, schedule, chat and preferences without replaying pending calls', async () => {
  const { auth, cache, storage, persisted } = runtime(path => {
    assert.equal(path, '/api/session');
    return Response.json({ ...session, data: {
      academics: { progress: { 11004: 'failed' }, preferences: { credits: 20 } },
      gradeCourses: { 11004: { grade: 40 } }, scheduleCourses: { 11006: { groupIds: ['1'] } },
      chat: [{ role: 'bot', pending: true, reply: { key: 'chat.answer.help' } }],
      topicFeedback: { through: 1, ratings: [] },
      user: { role: 'admin' }, announcements: ['not shared'],
    } });
  });
  await storage.initialize();
  assert.equal(auth.currentUser().role, 'student');
  assert.equal(auth.academics().progress[11004], 'failed');
  assert.equal(auth.academics().preferences.credits, 20);
  assert.equal(cache.get().scheduleCourses[11006].groupIds[0], '1');
  assert.equal(cache.get().gradeCourses[11004].grade, 40);
  assert.equal(cache.get().chat[0].pending, false);
  assert.equal(cache.get().topicFeedback.through, 1);
  assert.equal(cache.get().announcements.length, 0);
  assert.equal(persisted.length, 0);
});

test('account writes are serialized and include the correct username and private fields only', async () => {
  const calls = [];
  let release;
  const firstWrite = new Promise(resolve => { release = resolve; });
  const { auth, cache, storage, persisted } = runtime(async (url, body, method) => {
    if (url === '/api/session') return Response.json(session);
    if (url === '/api/logout') {
      assert.equal(body.username, user.username);
      return Response.json({ ok: true });
    }
    assert.equal(url, '/api/data');
    assert.equal(method, 'PUT');
    calls.push(body);
    if (calls.length === 1) await firstWrite;
    return Response.json({ revision: body.revision + 1 });
  });
  await storage.initialize();
  auth.updateCourseProgress('11004', 'failed');
  auth.updateAcademicPreferences({ credits: '18', interest: 'math', curriculumYear: '2026-2027' });
  cache.update(state => { state.gradeCourses[11004] = { grade: 42 }; }, 'grades:changed');
  cache.update(state => { state.chat.push({ role: 'user', text: 'fixture question' }); });
  assert.equal(calls.length, 1);
  const signingOut = auth.logout();
  release();
  await signingOut;
  assert.deepEqual(calls.map(body => body.revision), [0, 1]);
  assert.equal(calls[1].username, user.username);
  assert.deepEqual(Object.keys(calls[1].data).sort(), ['academics', 'chat', 'gradeCourses', 'scheduleCourses', 'topicFeedback']);
  assert.equal(calls[1].data.academics.preferences.credits, 18);
  assert.equal(calls[1].data.academics.progress[11004], 'failed');
  assert.equal(calls[1].data.gradeCourses[11004].grade, 42);
  assert.equal(calls[1].data.chat[0].text, 'fixture question');
  assert.ok(!persisted.join('').includes('fixture question'));
  assert.equal(cache.get().chat.length, 0);
  assert.equal(auth.currentUser(), null);
});

test('a revision conflict never overwrites another tab or silently discards changes', async () => {
  let writes = 0;
  const { auth, storage } = runtime(url => {
    if (url === '/api/session') return Response.json(session);
    writes += 1;
    return Response.json({ error: 'conflict' }, { status: 409 });
  });
  await storage.initialize();
  auth.updateCourseProgress('11004', 'failed');
  await storage.flush();
  assert.equal(storage.getStatus(), 'conflict');
  auth.updateCourseProgress('11006', 'passed');
  await auth.logout();
  assert.equal(auth.currentUser().username, user.username);
  assert.equal(writes, 1);
});

test('registration, login and profile updates send only expected fields to the local API', async () => {
  const { auth, storage } = runtime((path, body) => {
    switch (path) {
      case '/api/session':
        return Response.json({ enabled: true, user: null });
      case '/api/register':
        assert.equal(body.role, undefined);
        assert.equal(body.confirmPassword, undefined);
        return Response.json({ username: body.username });
      case '/api/login':
        return Response.json(session);
      case '/api/profile':
        assert.deepEqual(Object.keys(body).sort(), ['name', 'semester', 'studentId', 'username', 'year']);
        return Response.json({ user: { ...user, ...body } });
      default:
        throw new Error('Unexpected request');
    }
  });
  await storage.initialize();
  const input = { ...user, role: 'admin', password: 'test-only', confirmPassword: 'test-only' };
  assert.equal((await auth.register(input)).username, user.username);
  assert.equal((await auth.login(user.username, input.password)).profile.role, 'student');
  assert.equal((await auth.updateProfile({ ...user, semester: 3 })).profile.semester, 3);
  assert.equal(auth.currentUser().semester, 3);
});
