import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { handleSharedStorage } from '../backend/shared-storage.mjs';

const admin = { username: 'staff', role: 'admin' };
const student = { username: 'test', role: 'student', department: 'softwareEngineering' };

function storage() {
  const rows = { dailyUsage: [], sharedContent: [], feedback: [] };
  const db = {
    collection(name) {
      const records = rows[name];
      return {
        find: () => ({ toArray: async () => structuredClone(records) }),
        insertOne: async item => records.push(item),
        async updateOne(query, updates) {
          let record = records.find(item => item._id === query._id);
          if ((record?.version ?? 0) !== (query.version ?? 0)) return { matchedCount: 0 };
          if (!record) {
            record = { _id: query._id };
            records.push(record);
          }
          Object.assign(record, updates.$set);
          for (const [field, value] of Object.entries(updates.$inc)) {
            const keys = field.split('.');
            const key = keys.pop();
            const target = keys.reduce((obj, path) => obj[path] ??= {}, record);
            target[key] = (target[key] ?? 0) + value;
          }
          return { matchedCount: 1 };
        },
      };
    },
  };
  async function call(user, url, method, body, headers) {
    const req = { url, method, headers };
    let response;
    const res = {
      writeHead(status) {
        this.status = status;
      },
      end(json) {
        response = new Response(json, { status: this.status });
      },
    };
    await handleSharedStorage({ req, res, db, user, body });
    return response;
  }
  return { rows, call };
}

async function browser(call, user) {
  const context = vm.createContext({
    crypto: webcrypto, URL, AbortSignal, structuredClone,
    localStorage: { getItem: () => null, setItem() { throw Error('Unexpected offline write'); } },
    fetch: (url, { method, body, headers }) => call(user, url, method, body && JSON.parse(body),
      { 'x-swbot-account': headers['X-SWBOT-Account'] }),
  });
  context.window = context;
  for (const file of [
    'core/events', 'DataAccess/offlineCache', 'DataAccess/anonymous-activity', 'DataAccess/apiClient',
    'DataAccess/resource-store', 'DataAccess/announcement-store', 'DataAccess/shared-storage',
    'Localization/app-messages', 'Localization/content-messages', 'Localization/resource-management-messages',
    'Localization/translation-service',
  ]) {
    vm.runInContext(readFileSync(new URL('../js/' + file + '.js', import.meta.url), 'utf8'), context);
  }
  const app = context.SWBOT;
  app.user = { Auth: { currentUser: () => user, departments: [student.department] } };
  await app.sharedStorage.start(user);
  return app;
}

test('shared admin writes survive sessions and students receive only published, scoped content', async () => {
  const { rows, call } = storage();
  const first = await browser(call, admin);
  const concurrent = await browser(call, admin);
  const text = { he: 'test', ar: 'test' };
  const item = { category: 'general', department: student.department, published: true, question: text, answer: text };
  const faq = await first.api.saveFAQ(item);
  assert.ok(faq.id);
  assert.equal((await concurrent.api.saveFAQ(item)).error, 'storage.sharedConflict');
  assert.equal(rows.sharedContent[0].version, 1);
  const draft = await first.api.saveFAQ({ ...item, published: false });
  assert.ok(draft.id);
  const form = await first.api.saveForm({ ...item, title: text, description: text, url: 'https://w3.braude.ac.il/' });
  assert.ok(form.id);
  const announcement = await first.api.saveAnnouncement({
    translations: { he: { title: 'Test', body: 'Test' } },
    category: 'academic', department: student.department, publicationDate: '2020-01-01', status: 'published',
  });
  assert.ok(announcement.id);
  const viewer = await browser(call, student);
  assert.ok(viewer.api.faq().some(entry => entry.id === faq.id));
  assert.ok(viewer.api.forms().some(entry => entry.id === form.id));
  assert.ok(viewer.api.visibleAnnouncements().some(entry => entry.id === announcement.id));
  const response = await (await call(student, '/api/storage/shared', 'GET')).json();
  assert.ok(!response.faq.items.some(entry => entry.id === draft.id));
  const other = await browser(call, { ...student, department: 'computerScience' });
  assert.ok(!other.api.faq().some(entry => entry.id === faq.id));
  assert.ok(!other.api.visibleAnnouncements().some(entry => entry.id === announcement.id));
  assert.equal((await call(student, '/api/storage/shared', 'PUT', {})).status, 403);
  assert.equal((await call(admin, '/api/storage/shared', 'PUT', { kind: 'forms', version: 1, items: [{}] })).status, 400);
  assert.equal((await call(admin, '/api/storage/shared', 'GET', undefined, { 'x-swbot-account': 'test' })).status, 409);
});

test('feedback is anonymous, usage is counted once, and analytics are admin-only', async () => {
  const { rows, call } = storage();
  const client = await browser(call, student);
  const request = client.activity.begin('other', true);
  client.activity.complete(request, { topic: 'courses', mode: 'local', unanswered: true });
  client.activity.submit({
    createdAt: new Date().toISOString(), topic: 'courses', kind: 'topic',
    department: 'unknown', rating: 4, responseModes: ['local'], comment: 'example@example.org 99999999',
  });
  await client.sharedStorage.flush();
  assert.equal(rows.feedback.length, 1);
  assert.equal(rows.feedback[0].department, student.department);
  assert.equal(rows.feedback[0].username, undefined);
  assert.doesNotMatch(rows.feedback[0].comment, /99999999|@/);
  assert.equal(rows.dailyUsage[0].questions, 1);
  assert.equal((await call(student, '/api/storage/feedback', 'GET')).status, 403);
  const manager = await browser(call, admin);
  assert.equal(manager.activity.records().length, 1);
  assert.equal(manager.cache.usageStats().chatMessages, 1);
  assert.equal(manager.cache.usageStats().unanswered, 1);
  assert.equal((await call(student, '/api/storage/feedback', 'POST', {
    topic: 'general.invalid', kind: 'usage', mode: 'local',
  })).status, 400);
});
