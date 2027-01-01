import { editable, days } from './courseEdit.mjs';

let revision = null;
let generation = 0;
const api = SWBOT.api;
const refresh = api.refreshCatalog;
const demo = api.groups;
const officialTimes = api.timedSections;
api.timedSections = (code, department, year, term) => {
  if (api.curriculum(code, department, year)?.adminSections) return [];
  return officialTimes(code, department, year, term);
};

function publish(snapshot) {
  generation += 1;
  revision = snapshot.revision;
  SWBOT.CATALOG = snapshot.catalog;
  SWBOT.ACADEMIC_PROGRAMS = snapshot.programs;
  SWBOT.bus.emit('data:changed');
}

export async function loadCatalog() {
  const request = ++generation;
  try {
    const response = await fetch('/api/catalog', { signal: AbortSignal.timeout(10000) });
    if (!response.ok) return;
    const snapshot = await response.json();
    if (request === generation && Array.isArray(snapshot.catalog) && Array.isArray(snapshot.programs)) publish(snapshot);
  } catch {
    // The bundled catalog stays usable offline. Writes still require the server revision.
  }
}

api.refreshCatalog = async (...args) => {
  const result = await refresh(...args);
  if (!result.error) await loadCatalog();
  return result;
};
api.catalogRevision = () => revision;
api.editableCourse = (code, department, year) => {
  const row = api.curriculum(code, department, year);
  return row ? editable(api.course(code), row) : null;
};
api.changeCourse = async change => {
  try {
    const response = await fetch('/api/admin/course', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(change), signal: AbortSignal.timeout(15000),
    });
    if (response.ok) {
      publish(await response.json());
      return {};
    }
    if (response.status === 409) await loadCatalog();
    return { error: ({ 400: 'invalid', 401: 'forbidden', 403: 'forbidden', 409: 'conflict' })[response.status] ?? 'unavailable' };
  } catch {
    return { error: 'unavailable' };
  }
};
api.groups = (...scope) => api.curriculum(...scope)?.adminEdited ? [] : demo(...scope);

export function adminLabel() {
  return { he: 'עדכון מנהל מערכת', ar: 'تعديل مسؤول النظام', en: 'Administrator update' }[SWBOT.i18n.lang()];
}

// Local meetings are selectable, but never enter the public timetable evidence used by AI.
export function adminGroups(record) {
  if (!record?.adminSections || !record.academicYear.split('-').includes(record.adminSectionsAt?.slice(0, 4))) return [];
  const hours = t => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60;
  const types = { '-N1': 'lecture', '-N8': 'lab', '-N9': 'tutorial' };
  return record.adminSections.map(({ section, meetings }) => {
    const [, , kind, group, part] = section.split(',');
    return {
      id: section, verificationStatus: 'admin',
      label: [group.slice(2), part.slice(2)].filter(Boolean).join('/') + ' · ' + meetings[0].term + ' · ' + record.academicYear,
      meetings: meetings.map(m => ({
        typeId: types[kind] ?? 'other', day: days.indexOf(m.day.slice(4)),
        start: hours(m.start), end: hours(m.end),
      })),
    };
  });
}
