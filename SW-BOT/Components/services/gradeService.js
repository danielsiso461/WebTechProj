SWBOT.grades = SWBOT.grades || {};

const validGrade = (grade) => Number.isFinite(grade) && grade >= 0 && grade <= 100;
const validCredits = (credits) => Number.isFinite(credits) && credits > 0;

function summarize(items) {
  const seenCodes = new Set();
  let weighted = 0;
  let credits = 0;
  let count = 0;
  for (const item of items) {
    if (!validGrade(item.grade) || !validCredits(item.credits) || seenCodes.has(item.code)) continue;
    if (item.code !== undefined) seenCodes.add(item.code);
    weighted += item.grade * item.credits;
    credits += item.credits;
    count++;
  }
  return { average: credits ? weighted / credits : null, credits, count };
}

function creditsFor(course, entry) {
  if (!course) return null;
  const scope = entry?.creditScope;
  const curriculum = SWBOT.api.curriculum(
    course.code, scope?.department ?? SWBOT.cache.get().user?.department, scope?.academicYear,
  );
  if (curriculum) return curriculum.credits;
  return scope ? null : course.credits;
}

SWBOT.grades.rules = {
  setPick(code, on, curriculum) {
    if (on && !SWBOT.api.course(code)) return false;
    SWBOT.cache.update(({ gradeCourses }) => {
      if (!on) delete gradeCourses[code];
      else gradeCourses[code] ??= {
        grade: null,
        creditScope: curriculum?.department
          ? { department: curriculum.department, academicYear: curriculum.academicYear }
          : null,
      };
    });
    return true;
  },
  setGrade(code, grade) {
    if (!Object.hasOwn(SWBOT.cache.get().gradeCourses, code) || (grade !== null && !validGrade(grade))) return false;
    SWBOT.cache.update(({ gradeCourses }) => { gradeCourses[code].grade = grade; }, 'grades:changed');
    return true;
  },
  clear() {
    SWBOT.cache.update((state) => { state.gradeCourses = {}; });
  },
  creditsFor,
  validCredits,
  weightedAverage(items) {
    const { average } = summarize(items);
    return average === null ? null : Math.round(average * 10) / 10;
  },
  summary() {
    return summarize(Object.entries(SWBOT.cache.get().gradeCourses).map(([code, entry]) => ({
      code, credits: creditsFor(SWBOT.api.course(code), entry), grade: entry.grade,
    })));
  },
};
