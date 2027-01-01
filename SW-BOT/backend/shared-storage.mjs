// Authentication, request size and same-origin checks are performed by the account router.
const departments = ['softwareEngineering', 'informationSystems', 'computerScience'];
const kinds = ['announcements', 'faq', 'forms'];
const languages = ['he', 'ar', 'en'];
const categories = ['registration', 'courses', 'timetable', 'exams', 'grades', 'regulations', 'forms', 'general'];
const topics = ['recommendations', 'registration', 'credits', 'courseTypes', 'grades', 'exams',
  'schedule', 'prerequisites', 'courses', 'regulations', 'forms', 'general'];
const modes = ['ai', 'local', 'rule'];
const campusClock = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem' });

function send(res, code, payload) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function fields(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => keys.includes(key));
}

function text(value, limit) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
}

function localized(value, limit) {
  return fields(value, languages) && text(value.he, limit) && text(value.ar, limit) &&
    (value.en === undefined || text(value.en, limit));
}

function content(value) {
  return value === null || (fields(value, ['title', 'body']) && text(value.title, 180) && text(value.body, 6000));
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
}

function httpsUrl(value) {
  if (!text(value, 2048) || !/^https:\/\/[^/?#]/i.test(value) || /[\p{White_Space}\p{Cc}\\]/u.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

const common = ['id', 'department', 'category', 'sample', 'createdAt', 'updatedAt'];
function validRecord(kind, item) {
  if (!item || typeof item.id !== 'string' || !/^[\w-]{1,100}$/.test(item.id) ||
      typeof item.sample !== 'boolean' || ![item.createdAt, item.updatedAt].every(value =>
        value === null || (typeof value === 'string' && Number.isFinite(Date.parse(value))))) return false;
  if (kind === 'announcements') {
    return fields(item, [...common, 'priority', 'publicationDate', 'expirationDate', 'status', 'translations', 'original']) &&
      ['general', 'registration', 'exams', 'academic', 'career'].includes(item.category) &&
      ['normal', 'high'].includes(item.priority) && ['draft', 'published'].includes(item.status) &&
      [...departments, 'all'].includes(item.department) && validDate(item.publicationDate) &&
      (item.expirationDate === null || (validDate(item.expirationDate) && item.expirationDate >= item.publicationDate)) &&
      content(item.original) && fields(item.translations, languages) &&
      languages.every(lang => content(item.translations[lang])) &&
      Boolean(item.sample || item.original || item.translations.he || item.translations.ar);
  }
  if (!categories.includes(item.category) || typeof item.published !== 'boolean' ||
      !(item.department === null || departments.includes(item.department))) return false;
  if (kind === 'faq') {
    return fields(item, [...common, 'published', 'question', 'answer']) &&
      localized(item.question, 250) && localized(item.answer, 4000);
  }
  return fields(item, [...common, 'published', 'title', 'description', 'url']) &&
    localized(item.title, 250) && localized(item.description, 2000) &&
    ((item.sample && item.url === null) || httpsUrl(item.url));
}

function visible(kind, item, user, today) {
  if (user.role === 'admin') return true;
  if (kind !== 'announcements') return item.published && (!item.department || item.department === user.department);
  return item.status === 'published' && item.publicationDate <= today &&
    (!item.expirationDate || today <= item.expirationDate) &&
    (item.department === 'all' || item.department === user.department);
}

async function shared({ req, res, db, user, body }) {
  const collection = db.collection('sharedContent');
  if (req.method === 'GET') {
    const documents = await collection.find({ _id: { $in: kinds } }).toArray();
    const today = campusClock.format(new Date());
    const snapshot = {};
    for (const { _id, version, items } of documents) {
      snapshot[_id] = { version, items: items.filter(item => visible(_id, item, user, today)) };
    }
    return send(res, 200, snapshot);
  }
  if (user.role !== 'admin') return send(res, 403, { error: 'denied' });
  if (req.method !== 'PUT') return send(res, 405, { error: 'method' });
  const { kind, version, items } = body ?? {};
  if (!fields(body, ['kind', 'version', 'items']) || !kinds.includes(kind) || !Number.isSafeInteger(version) ||
      version < 0 || !Array.isArray(items) || !items.every(item => validRecord(kind, item)) ||
      new Set(items.map(item => item.id)).size !== items.length) {
    return send(res, 400, { error: 'invalid' });
  }
  // Concurrent administrators must not silently overwrite each other's edits.
  try {
    const result = await collection.updateOne(
      { _id: kind, version },
      { $set: { items }, $inc: { version: 1 } },
      { upsert: version === 0 },
    );
    if (result.matchedCount || result.upsertedCount) return send(res, 200, { version: version + 1 });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  return send(res, 409, { error: 'conflict' });
}

async function feedback({ req, res, db, user, body }) {
  if (req.method === 'GET') {
    if (user.role !== 'admin') return send(res, 403, { error: 'denied' });
    const records = await db.collection('feedback').find({}, { projection: { _id: 0 } }).toArray();
    const days = await db.collection('dailyUsage').find({}).toArray();
    return send(res, 200, { feedback: records, days: Object.fromEntries(days.map(({ _id, ...data }) => [_id, { modes: {}, ...data }])) });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  const department = departments.includes(user.department) ? user.department : 'unknown';
  const { kind, topic, mode, responseModes, rating, reaction, comment } = body ?? {};
  if (!topics.includes(topic)) return send(res, 400, { error: 'invalid' });
  const now = new Date();
  if (kind === 'usage') {
    if (!fields(body, ['kind', 'topic', 'mode', 'unanswered', 'aiUnavailable', 'conversation']) ||
        ![...modes, 'unknown'].includes(mode) ||
        ![body.unanswered, body.aiUnavailable, body.conversation].every(value => typeof value === 'boolean')) {
      return send(res, 400, { error: 'invalid' });
    }
    // Only fixed, allow-listed dimension values can form a MongoDB update path.
    const prefix = 'breakdown.' + topic + '/' + mode;
    const inc = {
      questions: 1, conversations: Number(body.conversation),
      ['topics.' + topic]: 1, unanswered: Number(body.unanswered), aiFallbacks: Number(body.aiUnavailable),
      [prefix + '.questions']: 1, [prefix + '.unanswered']: Number(body.unanswered),
      [prefix + '.aiFallbacks']: Number(body.aiUnavailable),
    };
    if (mode !== 'unknown') inc['modes.' + mode] = 1;
    await db.collection('dailyUsage').updateOne(
      { _id: campusClock.format(now) + '/' + department }, { $inc: inc }, { upsert: true },
    );
  } else {
    if (!fields(body, ['kind', 'topic', 'rating', 'reaction', 'comment', 'responseModes']) ||
        !(kind === 'answer' ? ['up', 'down'].includes(reaction) && rating === null :
          kind === 'topic' && reaction === null && Number.isInteger(rating) && rating >= 1 && rating <= 5) ||
        !Array.isArray(responseModes) || responseModes.length > modes.length ||
        !responseModes.every(value => modes.includes(value)) || typeof comment !== 'string' || comment.length > 500) {
      return send(res, 400, { error: 'invalid' });
    }
    // Do not persist the session, identity, chat transcript or client-supplied timestamp.
    await db.collection('feedback').insertOne({
      kind, department, topic, rating, reaction, responseModes, createdAt: now.toISOString(),
      comment: comment.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[…]').replace(/\p{Nd}{7,}/gu, '[…]'),
    });
  }
  return send(res, 201, { saved: true });
}

export async function handleSharedStorage(context) {
  const { req, res, user } = context;
  if (!['admin', 'student'].includes(user?.role)) return send(res, 403, { error: 'denied' });
  // The session cookie may change in a second tab while this tab is open.
  const owner = req.headers?.['x-swbot-account'];
  if (owner !== undefined && owner !== encodeURIComponent(user.username)) {
    return send(res, 409, { error: 'session-changed' });
  }
  const path = req.url.split('?')[0];
  if (path === '/api/storage/shared') return shared(context);
  if (path === '/api/storage/feedback') return feedback(context);
  return send(res, 404, { error: 'not-found' });
}
