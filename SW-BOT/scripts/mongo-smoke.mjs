import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { MongoClient } from 'mongodb';
import { connectStorage } from '../backend/mongo-store.mjs';
import { createApplication } from '../backend/server.mjs';

// The test starts its own loopback process. Never accept a production database URI.
const root = resolve('.local');
await mkdir(root, { recursive: true });
const directory = await mkdtemp(join(root, 'mongo-qa-'));
const port = 32000 + Math.floor(Math.random() * 9000);
const uri = 'mongodb://127.0.0.1:' + port + '/swbot_qa';
const child = spawn(process.argv[2] || 'mongod', [
  '--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', String(port),
  '--logpath', join(directory, 'run.log'), '--wiredTigerCacheSizeGB', '0.25',
], { windowsHide: true, stdio: 'ignore' });
const exited = once(child, 'exit').catch(() => null);
let app;
let storage;
let origin;

async function restart() {
  if (app) {
    await new Promise(resolve => app.close(resolve));
    await storage.close();
  }
  storage = await connectStorage({ uri });
  app = await createApplication({ db: storage.db });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  origin = 'http://127.0.0.1:' + app.address().port;
}

function browser() {
  let cookie = '';
  return async (path, body, expected = 200) => {
    const result = await fetch(origin + '/api/' + path, {
      method: !body ? 'GET' : ['data', 'profile', 'storage/shared'].includes(path) ? 'PUT' : 'POST',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    cookie = result.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    const payload = await result.json();
    assert.equal(result.status, expected, path + ' returned ' + result.status + ' ' + (payload.error ?? ''));
    return payload;
  };
}

const check = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
let owned = false;
try {
  await check.connect();
  assert.equal((await check.db().admin().serverStatus()).pid, child.pid);
  owned = true;
  await restart();
  const alice = browser();
  const bob = browser();
  const student = { department: 'softwareEngineering', semester: 1, year: 1, name: 'Fixture' };
  const first = { username: 'qa_alice', password: randomBytes(22).toString('hex') };
  const second = { username: 'qa_bob', password: randomBytes(22).toString('hex') };
  await alice('register', { ...first, ...student, studentId: '901001' }, 201);
  await bob('register', { ...second, ...student, studentId: '901002' }, 201);
  await alice('login', first);
  await bob('login', second);
  const data = {
    academics: { progress: { '11004': 'failed' }, preferences: { curriculumYear: '2026-2027', credits: 20, interest: '' } },
    gradeCourses: { '11004': { grade: 85 } },
    scheduleCourses: { '11006': {
      groupIds: ['-N11006,-N1,-N1,-N271200112,-N'], manualMeetings: [],
      curriculumScope: { department: 'softwareEngineering', academicYear: '2026-2027' },
    } },
    chat: [{ role: 'user', text: 'Test question' }],
    topicFeedback: { through: 0, ratings: [] },
  };
  const write = { username: first.username, data, revision: 0 };
  await alice('data', write);
  await alice('data', write, 409);
  await bob('data', write, 403);
  await alice('storage/feedback', {
    kind: 'topic', topic: 'general', comment: 'test', rating: 4, reaction: null, responseModes: ['local'],
  }, 201);
  await alice('storage/feedback', undefined, 403);
  await bob('storage/shared', { kind: 'announcements', items: [], version: 0 }, 403);
  await restart();
  assert.deepEqual((await alice('session')).data, data);
  assert.deepEqual((await bob('session')).data, {});
  await alice('logout', { username: first.username });
  assert.equal((await alice('session')).user, null);
  assert.equal((await alice('login', first)).revision, 1);
  await storage.db.collection('accounts').updateOne({ _id: second.username }, { $set: { role: 'admin' } });
  await bob('login', second);
  assert.equal((await bob('storage/feedback')).feedback.length, 1);
  await bob('storage/shared', { kind: 'announcements', items: [], version: 0 });
  await bob('storage/shared', { kind: 'announcements', items: [], version: 0 }, 409);
  console.log('MongoDB session, isolation, restart, revision and shared admin checks passed.');
} finally {
  if (app) await new Promise(resolve => app.close(resolve));
  await storage?.close();
  if (owned) {
    await check.db().admin().command({ shutdown: 1, force: true }).catch(() => {});
  }
  await check.close();
  if (child.exitCode === null && !owned) child.kill();
  await Promise.race([exited, delay(6000, null, { ref: false })]);
  if (child.exitCode !== null && directory.startsWith(join(root, 'mongo-qa-'))) {
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  }
}
