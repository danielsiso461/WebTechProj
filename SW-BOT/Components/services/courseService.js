const courseSearch = {
  matches(course, query) {
    const q = SWBOT.i18n.searchText(query);
    return !q || course.code.startsWith(q) ||
      ['he', 'ar', 'en'].some((language) => SWBOT.i18n.searchText(SWBOT.i18n.courseName(course, language)).includes(q)) ||
      course.curricula.some((record) => SWBOT.i18n.searchText(record.name).includes(q)) ||
      (course.lecturers || []).some((lecturer) => SWBOT.i18n.searchText(lecturer).includes(q));
  },
};

function curriculumFor(course, filter = {}) {
  return course?.curricula?.find((record) =>
    (filter.department === undefined || filter.department === 'all' || record.department === filter.department) &&
    (filter.year === undefined || filter.year === 'all' || record.academicYear === filter.year) &&
    (filter.semester === undefined || filter.semester === 'all' || String(record.semester) === filter.semester) &&
    (filter.type === undefined || filter.type === 'all' || record.elective === (filter.type === 'elective'))) || null;
}

function selectCourse(code, action, on, curriculum) {
  return action === 'grades'
    ? SWBOT.grades.rules.setPick(code, on, curriculum)
    : SWBOT.schedule.rules.setPick(code, on, curriculum);
}

function displayCourseValue(value) {
  return value === null || value === undefined ? SWBOT.i18n.t('courses.unknown') : SWBOT.i18n.number(value);
}

function displayRequirements(values) {
  if (values === null) return SWBOT.i18n.t('courses.unknown');
  return values.length ? values.join(', ') : SWBOT.i18n.t('courses.noRequirements');
}

SWBOT.courses = SWBOT.courses || {};
SWBOT.courses.search = courseSearch;
SWBOT.courses.curriculumFor = curriculumFor;
SWBOT.courses.selectCourse = selectCourse;
SWBOT.courses.displayCourseValue = displayCourseValue;
SWBOT.courses.displayRequirements = displayRequirements;
