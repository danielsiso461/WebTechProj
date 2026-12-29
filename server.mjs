import { courseStore } from './course-changes.mjs';
import { refresh } from '../scripts/fetch-academic-courses.mjs';
import { createAccountsHandler } from './accounts.mjs';
import { connectStorage, localMongoUri } from './mongo-store.mjs';
import { buildCurriculumIndex, selectCurriculumRecords } from './curriculum-index.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { createGeminiInterpreter, createGeminiProvider } from './gemini.mjs';
import { DEFAULT_MODEL, ProviderError, describeProviderError, geminiSettings } from './gemini-transport.mjs';
import { MAX_QUESTION_LENGTH, isIntentCode, redactQuestion, validateInterpretation } from './academic-intent.mjs';
import { createCatalogRefreshHandler } from './catalog-refresh.mjs';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const MAX_BODY = 2048;
const LANGUAGES = new Set(['he', 'ar', 'en']);
const DEPARTMENTS = new Set(['softwareEngineering', 'computerScience', 'informationSystems']);
const INTENTS = new Set(['overview', 'prerequisites', 'comparison', 'recommendations']);
const STATIC_FILE = /^\/(?:index\.html|assets\/(?:sw-bot-logo\.svg|[a-zA-Z0-9_-]+\.(?:js|css))|(?:js|styles)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:js|css))$/;
const MIME = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml',
};

async function readApplicationData(relativePath) {
  const sandbox = { SWBOT: {} };
  sandbox.window = sandbox;
  const script = await readFile(new URL(relativePath, import.meta.url), 'utf8');
  runInNewContext(script, sandbox, { timeout: 1000 });
  return sandbox.SWBOT;
}

function isRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function officialCurriculum(record) {
  return ['cached-official', 'verified-official'].includes(record?.verificationStatus)
    && /^https:\/\/(?:w3\.braude\.ac\.il|braude\.ac\.il|info\.braude\.ac\.il)\//.test(record.sourceUrl);
}

function validScope({ language, department, academicYear }) {
  return LANGUAGES.has(language) && DEPARTMENTS.has(department)
    && typeof academicYear === 'string' && /^\d{4}-\d{4}$/.test(academicYear)
    && Number(academicYear.slice(5)) === Number(academicYear.slice(0, 4)) + 1;
}

function validInput(value) {
  if (!isRecord(value)) return false;
  const { language, intent, department, courseCodes } = value;
  return Object.keys(value).every((key) => ['language', 'intent', 'department', 'academicYear', 'courseCodes'].includes(key))
    && validScope(value) && INTENTS.has(intent)
    && Array.isArray(courseCodes) && courseCodes.length > 0 && courseCodes.length <= 6
    && courseCodes.every(isIntentCode);
}

function intentCourses(catalog, { department, academicYear }, translations, language) {
  const courses = [];
  for (const { code, curricula = [] } of catalog) {
    if (!isIntentCode(code)) continue;
    const scoped = curricula.filter((record) => record.department === department && record.academicYear === academicYear
      && officialCurriculum(record) && typeof record.name === 'string');
    if (!scoped.length) continue;
    if (scoped.length !== 1 || courses.some(item => item.code === code)) return [];
    const course = { code, name: scoped[0].name.slice(0, 160) };
    const translation = translations[code]?.[language];
    if (typeof translation === 'string') course.translation = translation.slice(0, 160);
    courses.push(course);
  }
  return courses;
}

function readIntent(value, catalog, translations) {
  if (!isRecord(value) || !validScope(value) || value.consent !== true
      || Object.keys(value).some((key) => !['language', 'department', 'academicYear', 'question', 'consent', 'context'].includes(key))
      || typeof value.question !== 'string' || !value.question.trim() || value.question.length > MAX_QUESTION_LENGTH) return null;

  const courses = intentCourses(catalog, value, translations, value.language);
  if (!courses.length) return null;
  const codes = new Set(courses.map(({ code }) => code));
  let context;
  if (value.context !== undefined) {
    if (!isRecord(value.context)) return null;
    const { awaiting, ...prior } = value.context;
    context = validateInterpretation(prior, codes);
    if (!context || (awaiting !== undefined && !['semester', 'credits', 'course', 'comparison'].includes(awaiting))) return null;
    if (awaiting) context.awaiting = awaiting;
  }
  const question = redactQuestion(value.question, codes);
  if (!/[\p{L}\p{N}]/u.test(question.replaceAll('[redacted]', ''))) return null;
  return { language: value.language, academicYear: value.academicYear, department: value.department, question, context, courses, codes };
}

function localOrigin(req) {
  const host = req.headers.host || '';
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host) || req.headers['sec-fetch-site'] === 'cross-site') return false;
  try {
    const origin = req.headers.origin;
    return !origin || new URL(origin).host === host;
  } catch {
    return false;
  }
}

const json = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
};

async function readJson(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > MAX_BODY) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

export async function createApplication({
  provider = null, interpreter = null, responseProvider, providerModel = DEFAULT_MODEL, configurationError = null,
  quarterly = false, db = null, catalog, courseNames, now = Date.now, catalogRefreshToken, catalogRefreshPassword, refreshCatalog,
} = {}) {
  const source = await readApplicationData('../js/DataAccess/catalog-data.js');
  const courses = await courseStore(db, {
    catalog: catalog ?? source.CATALOG,
    programs: source.ACADEMIC_PROGRAMS,
  }, rows => buildCurriculumIndex(rows, officialCurriculum), now);
  const update = (...args) => courses.refresh(refreshCatalog ?? refresh, ...args);
  courseNames ??= interpreter ? (await readApplicationData('../js/Localization/course-names.js')).courseNames : {};
  const handleAccounts = createAccountsHandler({ db, localOrigin, json, now, courses });
  const handleCatalogRefresh = createCatalogRefreshHandler({
    token: catalogRefreshToken,
    password: catalogRefreshPassword,
    refresh: update,
  });
  const timestamps = [];
  let active = 0;
  let pausedUntil = 0;

  let connection = null;
  let lastSuccess = null;
  let lastError = configurationError ? errorMetadata(configurationError) : null;

  function errorMetadata(error) {
    const { code, httpStatus, proxyStatus } = describeProviderError(error);
    return { code, httpStatus, ...(proxyStatus && { proxyStatus }) };
  }

  function status() {
    let state;
    if (configurationError?.code === 'invalid-model') state = 'unavailable';
    else if (!provider && !interpreter) state = 'unconfigured';
    else if (!connection || now() - connection.at >= 5 * 60_000) state = 'untested';
    else state = connection.state;
    return { state, provider: 'gemini', model: providerModel, lastSuccess, lastError, fallback: state !== 'connected' };
  }

  function recordConnection(error = null) {
    if (responseProvider !== 'gemini') return;
    const at = now();
    connection = { state: error ? 'unavailable' : 'connected', at };
    lastError = error ? errorMetadata(error) : null;
    if (!error) lastSuccess = new Date(at).toISOString();
  }

  async function runProvider(res, task) {
    const time = now();
    while (timestamps.length && timestamps[0] <= time - 60_000) timestamps.shift();
    if (time < pausedUntil || timestamps.length >= 6 || active >= 2) {
      const next = Math.max(pausedUntil, timestamps.length >= 6 ? timestamps[0] + 60_000 : time + 2000);
      return json(res, 429, { error: 'quota' }, { 'Retry-After': String(Math.ceil((next - time) / 1000)) });
    }
    timestamps.push(time);
    active += 1;
    try {
      const result = await task();
      recordConnection();
      return json(res, 200, { ...result, ...(responseProvider && { provider: responseProvider }) });
    } catch (error) {
      recordConnection(error ?? new ProviderError('unavailable'));
      if (error?.code === 'quota') {
        pausedUntil = now() + 60_000;
        return json(res, 429, { error: 'quota' }, { 'Retry-After': '60' });
      }
      if (error?.code === 'timeout' || error?.code === 'provider-timeout') return json(res, 504, { error: 'timeout' });
      return json(res, 502, { error: 'unavailable' });
    } finally {
      active -= 1;
    }
  }

  const server = createServer({ requestTimeout: 10_000, headersTimeout: 8_000 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.setHeader('Referrer-Policy', 'no-referrer');
    const path = req.url.split('?', 1)[0];
    if (path === '/api/catalog') {
      if (!localOrigin(req)) return json(res, 403, { error: 'origin' });
      if (req.method !== 'GET') return json(res, 405, { error: 'method' });
      if (courses.unavailable) return json(res, 503, { error: 'unavailable' });
      return json(res, 200, courses.snapshot());
    }
    if (await handleAccounts(req, res, path) !== false) return;
    if (path === '/api/admin/catalog-refresh') return handleCatalogRefresh(req, res);
    if (path === '/api/ai/status') {
      if (req.method !== 'GET') return json(res, 405, { error: 'method' }, { Allow: 'GET' });
      if (!localOrigin(req)) return json(res, 403, { error: 'origin' });
      return json(res, 200, status());
    }
    if (path === '/api/ai' || path === '/api/ai/intent') {
      if (req.method !== 'POST') return json(res, 405, { error: 'method' }, { Allow: 'POST' });
      if (!localOrigin(req)) return json(res, 403, { error: 'origin' });
      if (req.headers['content-type']?.split(';', 1)[0] !== 'application/json') return json(res, 415, { error: 'content-type' });
      if (Number(req.headers['content-length']) > MAX_BODY) return json(res, 413, { error: 'size' }, { Connection: 'close' });
      let body;
      try {
        body = await readJson(req);
      } catch {
        return json(res, 400, { error: 'invalid-request' });
      }
      if (path === '/api/ai/intent') {
        const input = readIntent(body, courses.read().catalog, courseNames);
        if (!input) return json(res, 400, { error: 'invalid-request' });
        if (!interpreter) return json(res, 503, { error: 'disabled' });
        if (!input.courses.length) return json(res, 422, { error: 'no-context' });
        const { codes, ...prompt } = input;
        return runProvider(res, async () => {
          const interpretation = validateInterpretation(await interpreter(prompt), codes);
          if (!interpretation) throw new ProviderError('invalid-response');
          return { interpretation };
        });
      }
      if (!validInput(body)) return json(res, 400, { error: 'invalid-request' });
      if (!provider) return json(res, 503, { error: 'disabled' });
      const records = selectCurriculumRecords(courses.read().index, body);
      if (!records.length) return json(res, 422, { error: 'no-context' });
      return runProvider(res, async () => {
        const result = await provider({ language: body.language, intent: body.intent, records });
        const sources = records.filter(({ code }) => result.courseCodes.includes(code)).map(({ code, sourceUrl }) => ({ code, sourceUrl }));
        return { answer: result.answer, sources };
      });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const file = path === '/' ? '/index.html' : path;
    if (!STATIC_FILE.test(file)) {
      res.writeHead(404).end();
      return;
    }
    try {
      let contents;
      if (file === '/index.html' || /^\/assets\/(?!sw-bot-logo\.svg)/.test(file)) {
        try {
          contents = await readFile(resolve(projectRoot, 'dist', '.' + file));
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
          contents = await readFile(resolve(projectRoot, '.' + file));
        }
      } else {
        contents = await readFile(resolve(projectRoot, '.' + file));
      }
      res.writeHead(200, { 'Content-Type': MIME[file.split('.').at(-1)], 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : contents);
    } catch {
      res.writeHead(404).end();
    }
  });
  if (quarterly) {
    const { startQuarterly } = await import('./quarterly.mjs');
    server.once('listening', () => {
      const last = source.QUARTERLY_REFRESH_AT ??
        Math.min(...source.ACADEMIC_PROGRAMS.map(item => Date.parse(item.retrievedAt)));
      const stop = startQuarterly({ refresh: update, last });
      server.once('close', stop);
    });
  }
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { HOST = '127.0.0.1', PORT = '4173' } = process.env;
  const { key, model, error } = geminiSettings();
  const options = error ? undefined : { key, model };
  let storage;
  if (process.env.MONGODB_URI || process.env.SWBOT_MONGODB === '1') {
    try {
      storage = await connectStorage({
        uri: process.env.MONGODB_URI || localMongoUri,
        database: process.env.SWBOT_MONGODB_DATABASE,
      });
    } catch {
      // A driver exception may contain connection details. Never print it.
      console.error('MongoDB storage unavailable. Check the local server and configuration.');
      process.exit(1);
    }
  }
  const app = await createApplication({
    quarterly: true,
    db: storage?.db,
    provider: createGeminiProvider(options),
    interpreter: createGeminiInterpreter(options),
    responseProvider: 'gemini',
    providerModel: model,
    configurationError: error,
    catalogRefreshToken: process.env.SWBOT_CATALOG_REFRESH_TOKEN,
    catalogRefreshPassword: process.env.SWBOT_CATALOG_ADMIN_PASSWORD,
  });
  if (storage) {
    app.once('close', () => storage.close().catch(() => {}));
  }
  app.listen(Number(PORT), HOST, () => console.log(`SW-BOT listening on ${HOST}:${app.address().port}`));
}
