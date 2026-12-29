import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const sourceUrl = 'https://info.braude.ac.il/yedion/fireflyweb.aspx?prgname=Enter_Search';
const majors = {
  softwareEngineering: 'הנדסת תוכנה',
  computerScience: 'מדעי המחשב',
  informationSystems: 'הנדסת מערכות מידע',
};
const normalize = text => text.replace(/\s+/g, '');
const clean = text => text.replaceAll('&nbsp;', ' ').replaceAll('&quot;', '"').trim();

// Only the reviewed year mapping is supported. A search selection alone cannot
// establish the year of a stateful detail response.
export function parseDetails(html, code, year) {
  const identity = html.match(/<strong>\s*(\d+) ([^<]+)<\/strong>/);
  if (identity?.[1] !== code || year !== '2026-2027' || !html.includes('שנה"ל: תשפ"ז')
      || !html.includes('/info/2027/' + code.padStart(7, '0') + '.pdf')) {
    throw new Error('Unconfirmed timetable scope');
  }
  const parts = html.split('תנאי קדם לנושא');
  if (parts.length !== 2) throw new Error('Missing or ambiguous requirements');
  const table = parts[1].split(/<\/div>\s*<\/div>\s*<\/div>\s*<\/article>/)[0];
  const rows = Array.from(table.matchAll(/<article class="row">([\s\S]*?)<\/article>/g),
    match => Array.from(match[1].matchAll(/<div class="col">([^<]*)<\/div>/g), cell => clean(cell[1])));
  if (rows.shift()?.join('|') !== 'סוג הקשר|אוכלוסייה לגביה תקף|נושא נקשר|חליפי'
      || !rows.length || rows.some(row => row.length !== 4 || !row[0] || !row[1] || !row[2])) {
    throw new Error('Unrecognized relationship table');
  }
  return {
    code, name: clean(identity[2]), academicYear: year, sourceUrl,
    relationships: rows.map(([type, population, subject, alternative]) =>
      ({ type, population, subject, alternative: alternative || null })),
  };
}

export function evidenceFor(detail, record, catalog) {
  const { department, academicYear } = record;
  if (!Object.hasOwn(majors, department) || academicYear !== detail.academicYear
      || normalize(record.name) !== normalize(detail.name)) return null;
  const resolve = name => {
    if (!name) return null;
    const matches = catalog.flatMap(course => course.curricula.filter(row =>
      row.department === department && row.academicYear === academicYear &&
      ['cached-official', 'verified-official'].includes(row.verificationStatus) &&
      /^https:\/\/w3\.braude\.ac\.il\//.test(row.sourceUrl) &&
      normalize(row.name) === normalize(name)).map(() => course.code));
    return matches.length === 1 ? matches[0] : null;
  };
  if (resolve(detail.name) !== detail.code) return null;
  const relationships = detail.relationships.filter(row => row.population === 'מגמה : ' + majors[department])
    .map(row => ({ ...row, subjectCode: resolve(row.subject), alternativeCode: resolve(row.alternative) }));
  return relationships.length ? { ...detail, department, relationships } : null;
}

async function fetchDetail(code, year, signal) {
  const cookies = new Map();
  async function request(fields) {
    const response = await fetch(fields ? new URL('fireflyweb.aspx', sourceUrl) : sourceUrl, {
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
      method: fields ? 'POST' : 'GET',
      body: fields && new URLSearchParams(fields),
      headers: { cookie: [...cookies.values()].join('; ') },
    });
    if (!response.ok) throw new Error('Timetable unavailable');
    for (const cookie of response.headers.getSetCookie()) {
      cookies.set(cookie.split('=')[0], cookie.split(';')[0]);
    }
    return response.text();
  }
  const form = await request();
  if (!form.includes('<option selected value="2027">2027 - תשפ"ז')) throw new Error('Review year selection');
  const results = await request({
    PRGNAME: 'S_LOOK_FOR_NOSE', ARGUMENTS: 'SubjectCode', SubjectCode: code, ChangeYear: '2027',
  });
  const listing = readListing(results, code);
  if (!listing.sections.length) throw new Error('Missing timed section');
  const section = listing.sections[0].section;
  const html = await request({ PRGNAME: 'S_CourseDetails', ARGUMENTS: section });
  const retrievedAt = new Date().toISOString();
  let detail = null;
  if (html.includes('תנאי קדם לנושא') && !html.includes('<!$MG_SUG_KESHER>')) {
    try {
      detail = { ...parseDetails(html, code, year), section, retrievedAt };
    } catch {
      // The independent search listing can still verify dated meeting rows.
      detail = null;
    }
  }
  return { listing: { ...listing, code, academicYear: year, sourceUrl, retrievedAt }, detail };
}

// Meeting times are evidence of a listing only. They cannot prove that
// registration is open, that seats remain or that a major may enroll.
export function readListing(html, code) {
  const titles = [...html.matchAll(/<h2[^>]*>\s*קורס\s+([^<]+?)\s+שנה"ל תשפ"ז\s*<\/h2>/g)];
  if (titles.length !== 1) throw new Error('Missing or ambiguous title');
  const sections = [];
  for (const block of html.split('data-progname="S_CourseDetails"').slice(1)) {
    const section = block.match(/^\s*data-arguments="([-N,\d]+)"/)?.[1];
    if (!section?.startsWith('-N' + code + ',')) throw new Error('Mixed course identity');
    const table = block.split('מערכת שעות')[1]?.split(/<\/div>\s*<\/div>\s*<br>/)[0] ?? '';
    const meetings = [];
    for (const row of table.matchAll(/<article class="row">([\s\S]*?)<\/article>/g)) {
      const [term, day, start, end] = Array.from(row[1].matchAll(/<div class="col">([\s\S]*?)<\/div>/g),
        cell => clean(cell[1]));
      if (!['א', 'ב', 'קיץ'].includes(term) || !/^יום (ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)$/.test(day)) continue;
      if (![start, end].every(time => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) || start >= end) continue;
      meetings.push({ term, day, start, end });
    }
    if (meetings.length) sections.push({ section, meetings, terms: [...new Set(meetings.map(item => item.term))] });
  }
  return { name: clean(titles[0][1]), sections };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = new URL('../js/DataAccess/catalog-data.js', import.meta.url);
  const original = await readFile(path, 'utf8');
  const catalog = JSON.parse(original.split('SWBOT.CATALOG = ')[1].split('];')[0].trimEnd().replace(/,$/, '') + ']');
  const selected = catalog.filter(course => process.argv[2] === 'all' || (process.argv[2] === 'missing' && !course.publicListing) || process.argv[2] === course.code);
  if (!selected.length) throw new Error('Expected catalog code or all');
  const counts = { attempted: 0, unmatched: 0, observations: 0, rules: 0 };
  let output = original;
  for (const course of selected) {
    const code = course.code;
    if (!/^\d{5,6}$/.test(code)) throw new Error('Invalid catalog code');
    const before = original.split('SWBOT.CATALOG = ')[1].split('];')[0].split('\n')
      .map(line => line.trim().replace(/,$/, '')).find(line => line.startsWith('{"code":"' + code + '"'));
    if (!before || JSON.stringify(JSON.parse(before)) !== JSON.stringify(course) || original.split(before).length !== 2) {
      throw new Error('Ambiguous catalog row');
    }
    counts.attempted += 1;
    const prior = JSON.stringify(course);
    try {
      const { listing, detail } = await fetchDetail(code, '2026-2027');
      for (const record of course.curricula) {
        if (record.academicYear !== listing.academicYear || normalize(record.name) !== normalize(listing.name)) continue;
        if (listing.sections.some(section => section.terms.length)) {
          course.publicListing = listing;
        }
        const evidence = detail && evidenceFor(detail, record, catalog);
        if (!evidence) continue;
        record.timetable = evidence;
        counts.rules += 1;
      }
      if (course.publicListing?.retrievedAt === listing.retrievedAt) counts.observations += 1;
      if (JSON.stringify(course) !== prior) {
        output = output.replace(before, () => JSON.stringify(course));
      }
    } catch (error) {
      counts.unmatched += 1;
      console.log(code, error.message.slice(0, 55));
      if (error.message === 'Timetable unavailable') throw error;
    }
    if (counts.attempted % 20 === 0) console.log(counts);
    await new Promise(resolve => setTimeout(resolve, 350));
  }
  console.log(counts);
  if (process.argv[3] === '--apply' && output !== original) {
    if (await readFile(path, 'utf8') !== original) throw new Error('Catalog changed');
    const temp = new URL('catalog-data.js.timetable.tmp', path);
    await writeFile(temp, output, { flag: 'wx' });
    await rename(temp, path);
  }
}


// One isolated public search session per code. A network or year error aborts the batch.
export async function refreshTimetable(catalog, signal, read = fetchDetail, pause = 350) {
  let found = 0;
  for (const course of catalog) {
    signal?.throwIfAborted();
    if (!/^\d{5,6}$/.test(course.code)) throw new Error('Invalid catalog code');
    if (!course.curricula.some(r => r.academicYear === '2026-2027')) throw new Error('Review timetable year');
    if (pause) await new Promise(resolve => setTimeout(resolve, pause));
    let result;
    try {
      result = await read(course.code, '2026-2027', signal);
    } catch (error) {
      if (!['Missing or ambiguous title', 'Missing timed section'].includes(error.message)) throw error;
      result = {};
    }
    const { listing, detail } = result;
    const rows = course.curricula.filter(r => listing && r.academicYear === listing.academicYear &&
      normalize(r.name) === normalize(listing.name));
    if (!rows.length || listing.code !== course.code || !listing.sections.some(s => s.meetings.length)) {
      if (course.publicListing?.sections?.some(s => s.meetings.length)) throw new Error('Previously timed course lost scope');
      continue;
    }
    const fetched = new Date(listing.retrievedAt);
    if (!listing.academicYear.split('-').includes(String(fetched.getUTCFullYear()))) throw new Error('Wrong listing year');
    course.publicListing = listing;
    found += 1;
    for (const row of rows) {
      const evidence = detail && evidenceFor(detail, row, catalog);
      if (evidence) row.timetable = evidence;
      else delete row.timetable;
    }
  }
  if (!found) throw new Error('No matched timetable listings');
}
