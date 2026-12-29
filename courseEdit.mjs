export const fields = [
  'department', 'academicYear', 'name', 'semester', 'elective', 'credits',
  'lecture', 'tutorial', 'lab', 'prerequisites', 'corequisites', 'requirementsText', 'description',
];
export const terms = ['א', 'ב', 'קיץ'];
export const days = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const exact = (obj, keys) => obj && Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key));
const code = value => typeof value === 'string' && /^\d{4,8}$/.test(value);
const text = value => typeof value === 'string' && value.length <= 4000;

export function sameScope(a, b) {
  return a.department === b.department && a.academicYear === b.academicYear;
}

function validGroup(group, id) {
  return exact(group, ['section', 'meetings']) && typeof group.section === 'string' &&
    group.section.length <= 60 && group.section.startsWith('-N' + id + ',') && /^-N\d+,-N\d+,-N(?:1|4|8|9|14),-N\d+,-N\d*$/.test(group.section) &&
    Array.isArray(group.meetings) && group.meetings.length > 0 && group.meetings.every(m =>
      exact(m, ['term', 'day', 'start', 'end']) && terms.includes(m.term) &&
      days.some(day => m.day === 'יום ' + day) &&
      typeof m.start === 'string' && typeof m.end === 'string' &&
      time.test(m.start) && time.test(m.end) && m.start < m.end && m.term === group.meetings[0].term);
}

export function validCourse(row, programs) {
  return exact(row, ['code', ...fields, 'lecturers', 'sections']) && code(row.code) &&
    programs.filter(p => sameScope(p, row)).length === 1 && text(row.name) && Boolean(row.name.trim()) &&
    [true, false, null].includes(row.elective) &&
    (row.semester === null || (Number.isInteger(row.semester) && row.semester >= 1 && row.semester <= 20)) &&
    [row.credits, row.lecture, row.tutorial, row.lab].every(n => n === null || (Number.isFinite(n) && n >= 0 && n <= 99)) &&
    [row.description, row.requirementsText].every(v => v === null || text(v)) &&
    [row.prerequisites, row.corequisites].every(list => list === null ||
      (Array.isArray(list) && list.every(v => code(v) && v !== row.code))) &&
    Array.isArray(row.lecturers) && row.lecturers.every(text) &&
    Array.isArray(row.sections) && row.sections.every(group => validGroup(group, row.code)) &&
    new Set(row.sections.map(g => g.section)).size === row.sections.length;
}

// Build the same preview on both sides. Never accept provenance supplied by a browser.
export function editable(course, record, now = Date.now()) {
  const listing = course.publicListing;
  let sections = [];
  if (record.adminSections) {
    sections = record.adminSections;
  } else if (listing?.code === course.code && listing.academicYear === record.academicYear &&
      listing.sourceUrl === 'https://info.braude.ac.il/yedion/fireflyweb.aspx?prgname=Enter_Search' &&
      listing.name?.replace(/\s/g, '') === record.name.replace(/\s/g, '') &&
      Date.parse(listing.retrievedAt) <= now &&
      record.academicYear.split('-').includes(String(new Date(listing.retrievedAt).getUTCFullYear()))) {
    const all = listing.sections ?? [];
    sections = all.map(({ section, meetings }) => ({ section, meetings })).filter(group =>
      validGroup(group, course.code) && all.filter(g => g.section === group.section).length === 1);
  }
  return structuredClone({
    code: course.code,
    ...Object.fromEntries(fields.map(key => [key, record[key] ?? null])),
    lecturers: record.lecturers ?? course.lecturers ?? [],
    sections,
  });
}
