import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import { sameScope, editable, validCourse } from '../Components/services/courseEdit.mjs';

const id = 'catalog';
const matches = (row, other) => row.code === other.code && sameScope(row, other);

export function applyChanges(base, edits) {
  const catalog = structuredClone(base);
  for (const edit of edits) {
    let course = catalog.find(item => item.code === edit.code);
    const rows = course?.curricula.filter(row => sameScope(row, edit)) ?? [];
    if (rows.length > 1) throw new Error('Ambiguous course');
    if (edit.deleted) {
      if (course) course.curricula = course.curricula.filter(row => !sameScope(row, edit));
      continue;
    }
    if (!course) {
      course = { code: edit.code, curricula: [], lecturers: [] };
      catalog.push(course);
    }
    // Retain refreshed fields unless an administrator explicitly changed them.
    const row = rows[0] ?? {};
    if (!rows.length) course.curricula.push(row);
    const values = { ...(!rows.length ? edit.fallback : {}), ...edit.patch };
    const { sections, code, ...details } = values;
    Object.assign(row, details, {
      adminEdited: true, verificationStatus: 'unverified', sourceUrl: null,
      availability: 'unverified', retrievedAt: edit.at,
    });
    delete row.timetable;
    if (sections && (edit.patch.sections || !rows.length)) {
      row.adminSections = sections;
      row.adminSectionsAt = edit.sectionsAt ?? edit.at;
    }
  }
  for (const course of catalog) {
    if (!edits.some(edit => edit.code === course.code)) continue;
    const first = course.curricula[0];
    if (!first) continue;
    for (const field of ['name', 'semester', 'elective', 'credits', 'lecture', 'tutorial', 'lab']) {
      course[field] = first[field];
    }
    if (course.curricula.length === 1 && first.lecturers) course.lecturers = first.lecturers;
  }
  return catalog.filter(item => item.curricula.length);
}

export async function courseStore(db, initial, build, now) {
  let collection;
  let saved;
  try {
    collection = db?.collection('courseChanges');
    saved = await collection?.findOne({ _id: id });
  } catch {
    // A missing overlay could resurrect deleted courses. Refuse writes and grounding until restart.
    return {
      unavailable: true,
      change: async () => 'unavailable',
      read: () => ({ catalog: [], index: new Map() }),
      refresh: async () => { throw new Error('Storage unavailable'); },
    };
  }
  let version = saved?.version ?? 0;
  let edits = saved?.edits ?? [];
  let busy = false;

  function prepare(base, changes) {
    const catalog = applyChanges(base.catalog, changes);
    return { base, catalog, index: build(catalog), revision: db ? randomUUID() : null };
  }
  let current = prepare(initial, edits);
  function snapshot() {
    return { catalog: current.catalog, programs: current.base.programs, revision: current.revision };
  }

  async function refresh(fetchCatalog, department, apply, options) {
    if (busy) throw new Error('Catalog busy');
    busy = true;
    try {
      let candidate;
      function validate(base) {
        if (!build(base.catalog).size) throw new Error('Empty curriculum refresh');
        candidate = prepare(base, edits);
      }
      const result = await fetchCatalog(department, apply, { ...options, validate });
      if (!candidate) validate(result);
      current = candidate;
      return edits.length ? { ...result, catalog: current.catalog } : result;
    } finally {
      busy = false;
    }
  }

  async function change({ revision, before, after }) {
    if (!db || busy || revision !== current.revision) return 'conflict';
    const row = after ?? before;
    if (!row || (after !== null && !validCourse(after, current.base.programs))) return 'invalid';
    const courses = current.catalog.filter(c => c.code === row.code);
    const records = courses[0]?.curricula.filter(r => sameScope(r, row)) ?? [];
    if (courses.length > 1 || records.length > 1) return 'conflict';
    const actual = records.length ? editable(courses[0], records[0], now()) : null;
    if (!equal(actual, before)) return 'conflict';
    if (equal(before, after)) return 'invalid';
    const { code, department, academicYear } = row;
    const at = new Date(now()).toISOString();
    const next = edits.filter(e => !matches(e, row));
    const edit = { code, department, academicYear, at, deleted: !after };
    if (after) {
      const previous = edits.find(e => matches(e, row));
      edit.patch = { ...previous?.patch };
      // Do not re-date imported times if a future source drops the entire course.
      edit.fallback = { ...after, sections: [] };
      for (const key of Object.keys(after)) {
        if (!before || !equal(after[key], before[key])) edit.patch[key] = after[key];
      }
      const timesChanged = !before || !equal(before.sections, after.sections);
      edit.sectionsAt = timesChanged ? at : previous?.sectionsAt ?? null;
      // A renamed record no longer matches the public listing by name.
      // Keep the previously reviewed hours with their original observation date.
      if (!timesChanged && before.name !== after.name && after.sections.length && !edit.patch.sections) {
        edit.patch.sections = after.sections;
        edit.sectionsAt = courses[0].publicListing?.retrievedAt;
      }
      if (edit.patch.sections?.length && edit.sectionsAt === at && !academicYear.split('-').includes(at.slice(0, 4))) return 'invalid';
    }
    next.push(edit);
    busy = true;
    try {
      const candidate = prepare(current.base, next);
      // One document and a version predicate protect concurrent admin writes.
      const result = await collection.updateOne({ _id: id, version },
        { $set: { edits: next, version: version + 1 } }, { upsert: version === 0 });
      if (!result.matchedCount && !result.upsertedCount) return 'conflict';
      version += 1;
      edits = next;
      current = candidate;
      return null;
    } catch (error) {
      return error.code === 11000 ? 'conflict' : 'unavailable';
    } finally {
      busy = false;
    }
  }
  return { snapshot, change, refresh, read: () => current };
}
