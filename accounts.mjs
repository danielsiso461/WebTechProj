import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const SESSION_MS = 8 * 60 * 60 * 1000;
const BODY_LIMIT = 1024 * 1024;
const COOKIE = 'swbot_sid';
const departments = new Set(['softwareEngineering', 'computerScience', 'informationSystems']);
const hash = value => createHash('sha256').update(value).digest('hex');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const only = (value, fields) => record(value) && Object.keys(value).every(key => fields.includes(key));
const courseCode = code => /^\d{4,8}$/.test(code);
const scopeYear = value => typeof value === 'string' && /^\d{4}-\d{4}$/.test(value) &&
  Number(value.slice(5)) === Number(value.slice(0, 4)) + 1;
const passwordKey = (password, salt) => derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });

export function normalizeUsername(value) {
  const name = typeof value === 'string' ? value.normalize('NFKC').trim().toLowerCase() : '';
  return /^[\p{L}\p{N}][\p{L}\p{N}\p{M}._-]{2,31}$/u.test(name) ? name : null;
}

function studentFields(body, department) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const studentId = typeof body.studentId === 'string' ? body.studentId.trim()
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15)) : '';
  if (!['string', 'number'].includes(typeof body.year) ||
      !['string', 'number'].includes(typeof body.semester)) return { error: 'auth.error.study' };
  const year = Number(body.year);
  const semester = Number(body.semester);
  if (!name || name.length > 128) return { error: 'auth.error.required' };
  if (!/^\d{1,32}$/.test(studentId)) return { error: 'auth.error.studentId' };
  if (!departments.has(department) || ![1, 2, 3, 4].includes(year) ||
      !Number.isInteger(semester) || semester < 1 || semester > 8) return { error: 'auth.error.study' };
  return { name, studentId, department, year, semester };
}

// Walk the whole payload, including nested chat and schedule metadata, before
// it can enter BSON or be merged back into a browser object.
function safeTree(value, depth = 0) {
  if (depth > 24) return false;
  if (Array.isArray(value)) return value.every(item => safeTree(item, depth + 1));
  if (record(value)) {
    return Object.entries(value).every(([key, item]) =>
      !/[.$\0]/.test(key) && !['__proto__', 'prototype', 'constructor'].includes(key) && safeTree(item, depth + 1));
  }
  return typeof value !== 'number' || Number.isFinite(value);
}

function validAcademics(value) {
  if (!only(value, ['preferences', 'progress'])) return false;
  const { preferences, progress } = value;
  if (!record(progress) || !Object.entries(progress).every(([code, status]) =>
    courseCode(code) && ['passed', 'completed', 'failed'].includes(status))) return false;
  if (!only(preferences, ['credits', 'interest', 'curriculumYear'])) return false;
  const { credits, interest, curriculumYear } = preferences;
  return (credits === null || (Number.isFinite(credits) && credits > 0 && credits <= 60))
    && typeof interest === 'string' && interest.length <= 100
    && (curriculumYear === '' || scopeYear(curriculumYear));
}

function validData(data) {
  if (!only(data, ['academics', 'scheduleCourses', 'gradeCourses', 'chat', 'topicFeedback'])) return false;
  if ('academics' in data && !validAcademics(data.academics)) return false;
  for (const key of ['scheduleCourses', 'gradeCourses']) {
    if (!(key in data)) continue;
    if (!record(data[key])) return false;
    for (const [code, entry] of Object.entries(data[key])) {
      if (!courseCode(code) || !record(entry)) return false;
      const scope = key === 'gradeCourses' ? entry.creditScope : entry.curriculumScope;
      if (scope != null && (!departments.has(scope.department) || !scopeYear(scope.academicYear))) return false;
      if (key === 'gradeCourses' && entry.grade != null &&
          (!Number.isFinite(entry.grade) || entry.grade < 0 || entry.grade > 100)) return false;
      if ('manualMeetings' in entry && (!Array.isArray(entry.manualMeetings) ||
          !entry.manualMeetings.every(item => record(item) && typeof item.id === 'string' &&
            Number.isInteger(item.day) && item.day >= 0 && item.day <= 6 &&
            ['lecture', 'tutorial', 'lab'].includes(item.typeId) &&
            Number.isFinite(item.start) && Number.isFinite(item.end) &&
            item.start >= 0 && item.start < item.end && item.end <= 24))) return false;
      if ('groupIds' in entry && (!Array.isArray(entry.groupIds) ||
          !entry.groupIds.every(id => typeof id === 'string' && id.length <= 60))) return false;
    }
  }
  if ('chat' in data && (!Array.isArray(data.chat) || !data.chat.every(item =>
    record(item) && ['bot', 'user'].includes(item.role)))) return false;
  if ('topicFeedback' in data) {
    const topic = data.topicFeedback;
    if (!record(topic) || !Number.isSafeInteger(topic.through) || topic.through < 0 ||
        !Array.isArray(topic.ratings)) return false;
  }
  return true;
}

function sessionId(req) {
  const value = (req.headers.cookie || '').split(';').map(item => item.trim())
    .find(item => item.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  return /^[a-f0-9]{64}$/.test(value) ? hash(value) : null;
}

function setCookie(value, age) {
  return { 'Set-Cookie': COOKIE + '=' + value + '; HttpOnly; Path=/api; SameSite=Strict; Max-Age=' + age };
}

function profile(account) {
  const { _id: username, role } = account;
  return { ...account.profile, username, role };
}

function snapshot(account) {
  return { enabled: true, user: profile(account), revision: account.revision, data: account.data };
}

async function readBody(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > BODY_LIMIT) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  try {
    const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return record(result) && safeTree(result) ? result : null;
  } catch {
    return null;
  }
}

const routes = new Map([
  ['/api/admin/course', ['POST']],
  ['/api/session', ['GET']],
  ['/api/register', ['POST']],
  ['/api/login', ['POST']],
  ['/api/logout', ['POST']],
  ['/api/profile', ['PUT']],
  ['/api/data', ['PUT']],
  ['/api/storage/shared', ['GET', 'PUT']],
  ['/api/storage/feedback', ['GET', 'POST']],
]);

export function createAccountsHandler({ db, localOrigin, json, now, courses }) {
  // Bounded per-process throttling suits this localhost-only server. In
  // particular, do not queue unlimited memory-intensive password derivations.
  let attempts = [];
  let active = 0;
  const fallbackSalt = randomBytes(16).toString('hex');
  return async function handleAccounts(req, res, path) {
    const methods = routes.get(path);
    if (!methods) return false;
    const fail = (status, error) => json(res, status, { error });
    try {
      if (!localOrigin(req)) return fail(403, 'origin');
      if (!methods.includes(req.method)) return fail(405, 'method');
      if (!db) {
        if (path === '/api/session') return json(res, 200, { enabled: false, user: null });
        return fail(503, 'disabled');
      }
      let body;
      if (req.method !== 'GET') {
        if (req.headers['content-type']?.split(';', 1)[0] !== 'application/json') return fail(415, 'content-type');
        if (Number(req.headers['content-length']) > BODY_LIMIT) return fail(413, 'size');
        body = await readBody(req);
        if (!body) return fail(400, 'invalid-request');
      }
      const accounts = db.collection('accounts');
      const sessions = db.collection('sessions');
      const id = sessionId(req);
      if (path === '/api/register' || path === '/api/login') {
        const registering = path === '/api/register';
        const fields = ['username', 'password'];
        if (registering) fields.push('name', 'studentId', 'department', 'semester', 'year');
        if (!only(body, fields)) return fail(400, 'invalid-request');
        const username = normalizeUsername(body.username);
        if (!username) return fail(400, 'auth.error.username');
        if (typeof body.password !== 'string' || body.password.length < 6 || body.password.length > 256) {
          return fail(400, 'auth.error.passwordLength');
        }
        if (registering && ['admin', 'student'].includes(username)) return fail(400, 'auth.error.reserved');
        const student = registering ? studentFields(body, body.department) : null;
        if (student?.error) return fail(400, student.error);
        const time = now();
        attempts = attempts.filter(stamp => stamp > time - 60000);
        if (active >= 2 || attempts.length >= 30) return fail(429, 'quota');
        attempts.push(time);
        active += 1;
        try {
          if (registering) {
            const salt = randomBytes(16).toString('hex');
            const key = await passwordKey(body.password, salt);
            try {
              await accounts.insertOne({
                _id: username, role: 'student', profile: student, salt,
                passwordHash: key.toString('hex'), revision: 0, data: {},
              });
            } catch (error) {
              if (error?.code === 11000) return fail(409, 'auth.error.duplicate');
              throw error;
            }
            return json(res, 201, { username });
          }
          const account = await accounts.findOne({ _id: username });
          const key = await passwordKey(body.password, account?.salt ?? fallbackSalt);
          if (!account || !timingSafeEqual(key, Buffer.from(account.passwordHash, 'hex'))) {
            return fail(401, 'auth.error.credentials');
          }
          if (id) await sessions.deleteOne({ _id: id });
          const token = randomBytes(32).toString('hex');
          await sessions.insertOne({
            _id: hash(token), username, role: account.role, expiresAt: new Date(now() + SESSION_MS),
          });
          return json(res, 200, snapshot(account), setCookie(token, SESSION_MS / 1000));
        } finally {
          active -= 1;
        }
      }

      // TTL cleanup is asynchronous. Explicit expiry and role checks are
      // mandatory even when the session document is still present.
      const session = id && await sessions.findOne({ _id: id, expiresAt: { $gt: new Date(now()) } });
      const account = session && await accounts.findOne({ _id: session.username, role: session.role },
        { projection: { salt: 0, passwordHash: 0 } });
      if (path === '/api/session') {
        return json(res, 200, account ? snapshot(account) : { enabled: true, user: null });
      }
      if (!account) return fail(401, 'auth.error.denied');
      if (path === '/api/admin/course') {
        if (account.role !== 'admin') return fail(403, 'forbidden');
        const error = await courses.change(body);
        if (error) return fail(({ conflict: 409, invalid: 400, unavailable: 503 })[error], error);
        return json(res, 200, courses.snapshot());
      }
      const user = profile(account);
      if (path.startsWith('/api/storage/')) {
        const { handleSharedStorage } = await import('./shared-storage.mjs');
        await handleSharedStorage({ req, res, db, user, body });
        return;
      }

      // A login in another tab replaces the cookie. Bind queued writes to
      // their original owner too, so they cannot overwrite the new account.
      if (body.username !== user.username) return fail(403, 'auth.error.denied');
      if (path === '/api/logout') {
        if (!only(body, ['username'])) return fail(400, 'invalid-request');
        await sessions.deleteOne({ _id: id });
        return json(res, 200, { ok: true }, setCookie('', 0));
      }
      if (path === '/api/profile') {
        if (user.role !== 'student') return fail(403, 'auth.error.denied');
        if (!only(body, ['username', 'name', 'studentId', 'year', 'semester'])) return fail(400, 'invalid-request');
        const student = studentFields(body, user.department);
        if (student.error) return fail(400, student.error);
        const changed = await accounts.updateOne({ _id: user.username, role: user.role }, { $set: { profile: student } });
        if (!changed.matchedCount) return fail(403, 'auth.error.denied');
        return json(res, 200, { user: { ...student, username: user.username, role: user.role } });
      }
      if (!only(body, ['username', 'data', 'revision']) || !Number.isSafeInteger(body.revision) ||
          body.revision < 0 || !validData(body.data)) return fail(400, 'invalid-request');
      const saved = await accounts.updateOne(
        { _id: user.username, role: user.role, revision: body.revision },
        { $set: { data: body.data }, $inc: { revision: 1 } },
      );
      if (!saved.matchedCount) return fail(409, 'stale');
      return json(res, 200, { revision: body.revision + 1 });
    } catch {
      if (!res.headersSent) return fail(503, 'storage-unavailable');
      res.end();
    }
  };
}
