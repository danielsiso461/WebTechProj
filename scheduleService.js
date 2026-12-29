import { adminGroups } from './catalogService.js';
SWBOT.schedule = SWBOT.schedule || {};

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const TYPES = ['lecture', 'tutorial', 'lab'];
const LEGACY_TYPES = { הרצאה: 'lecture', תרגול: 'tutorial', מעבדה: 'lab' };
const dayName = (index) => SWBOT.i18n.t(`academic.day.${index}`);
const groupName = (id) => SWBOT.i18n.t('academic.group', {
  group: /^\d+$/.test(id) ? SWBOT.i18n.number(id) : id,
});

function clock(hour) {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function laneSegments(meetings) {
  const lanes = [];
  const ends = [];
  const segments = [];
  for (const entry of [...meetings].sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (ends.every((end) => end <= entry.start)) {
      if (lanes.length) segments.push({ entries: lanes.splice(0), width: ends.length });
      ends.length = 0;
    }
    const available = ends.findIndex((end) => end <= entry.start);
    const lane = available === -1 ? ends.length : available;
    ends[lane] = entry.end;
    lanes.push({ meeting: entry, lane });
  }
  if (lanes.length) segments.push({ entries: lanes, width: ends.length });
  return segments;
}

function typeName(meeting) {
  if (meeting.typeId === 'other') return SWBOT.i18n.t('schedule.groupBundle');
  const type = meeting.typeId || LEGACY_TYPES[meeting.type];
  return type ? SWBOT.i18n.t(`academic.${type}`) : meeting.type;
}

function meeting(meetingData, withType) {
  return SWBOT.i18n.t(withType ? 'academic.meetingWithType' : 'academic.meeting', {
    day: dayName(meetingData.day),
    time: `${clock(meetingData.start)}–${clock(meetingData.end)}`,
    type: typeName(meetingData),
  });
}

function meetingLabel(meetingData) {
  if (['admin', 'public-timetable'].includes(meetingData.verificationStatus)) return meetingData.groupLabel;
  if (meetingData.verificationStatus === 'manual') return SWBOT.i18n.t('schedule.manual');
  if (meetingData.verificationStatus === 'demonstration') {
    return `${groupName(meetingData.groupId)} · ${SWBOT.i18n.t('academic.demoData')}`;
  }
  return groupName(meetingData.groupId);
}

function groupScope(selection) {
  return [
    selection?.curriculumScope?.department ?? SWBOT.cache.get().user?.department,
    selection?.curriculumScope?.academicYear,
  ];
}

function groupsFor(code, selection) {
  const scope = groupScope(selection);
  const row = SWBOT.api.curriculum(code, ...scope);
  if (row?.adminSections) return adminGroups(row);
  return [...SWBOT.api.publicGroups(code, ...scope), ...SWBOT.api.groups(code, ...scope)];
}

function groupType(group) {
  const types = [...new Set(group.meetings.map((entry) => entry.typeId))];
  return types.length === 1 && TYPES.includes(types[0]) ? types[0] : 'bundle';
}

function timeFromInput(value) {
  if (!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value)) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return hours + minutes / 60;
}

SWBOT.schedule.display = { group: groupName, meeting, meetingLabel, clock, laneSegments, type: typeName };
SWBOT.schedule.rules = {
  days: DAYS,
  types: TYPES,
  groupType,
  groupsFor,
  setPick(code, on, curriculum) {
    if (on && !SWBOT.api.course(code)) return false;
    SWBOT.cache.update(({ scheduleCourses }) => {
      if (!on) delete scheduleCourses[code];
      else scheduleCourses[code] ??= {
        groupIds: [],
        manualMeetings: [],
        curriculumScope: curriculum?.department
          ? { department: curriculum.department, academicYear: curriculum.academicYear }
          : null,
      };
    });
    return true;
  },
  clear() {
    SWBOT.cache.update((state) => { state.scheduleCourses = {}; });
  },
  setGroup(code, type, groupId) {
    const selection = SWBOT.cache.get().scheduleCourses[code];
    if (!selection) return false;
    const groups = groupsFor(code, selection);
    if (groupId && !groups.some((group) => group.id === groupId && groupType(group) === type)) return false;
    const removeTypes = !groupId ? [type] : type === 'bundle' ? ['bundle', ...TYPES] : [type, 'bundle'];
    const ids = groups.filter((group) => selection.groupIds.includes(group.id) && !removeTypes.includes(groupType(group)))
      .map((group) => group.id);
    if (groupId) ids.push(groupId);
    SWBOT.cache.update(() => { selection.groupIds = ids; });
    return true;
  },
  addManual(code, { day, typeId, start, end }) {
    const selection = SWBOT.cache.get().scheduleCourses[code];
    start = timeFromInput(start);
    end = timeFromInput(end);
    if (!selection || !DAYS.includes(day) || !TYPES.includes(typeId) || start === null || end === null || start >= end) return false;
    const id = `${day}-${typeId}-${start}-${end}`;
    if (!selection.manualMeetings.some((entry) => entry.id === id)) {
      SWBOT.cache.update(() => { selection.manualMeetings.push({ id, day, typeId, start, end }); });
    }
    return true;
  },
  removeManual(code, id) {
    const selection = SWBOT.cache.get().scheduleCourses[code];
    if (selection) SWBOT.cache.update(() => {
      selection.manualMeetings = selection.manualMeetings.filter((entry) => entry.id !== id);
    });
  },
  meetings(picks) {
    const result = [];
    for (const [code, selection] of Object.entries(picks)) {
      const course = SWBOT.api.course(code);
      if (!course) continue;
      for (const group of groupsFor(code, selection)) {
        if (!selection.groupIds.includes(group.id)) continue;
        for (const entry of group.meetings) result.push({
          ...entry, code, name: course.name, groupId: group.id, groupLabel: group.label,
          verificationStatus: group.verificationStatus || 'demonstration',
        });
      }
      for (const entry of selection.manualMeetings) result.push({ ...entry, code, name: course.name, verificationStatus: 'manual' });
    }
    return result;
  },
  conflicts(meetings) {
    const pairs = [];
    for (let i = 0; i < meetings.length; i++) {
      for (let j = i + 1; j < meetings.length; j++) {
        const a = meetings[i];
        const b = meetings[j];
        if (a.day === b.day && a.start < b.end && b.start < a.end) pairs.push([a, b]);
      }
    }
    return pairs;
  },
  weeklyHours(meetings) {
    return DAYS.map((day) => meetings.filter((entry) => entry.day === day)
      .reduce((sum, entry) => sum + entry.end - entry.start, 0));
  },
};
