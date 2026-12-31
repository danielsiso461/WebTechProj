import { useEffect, useState } from 'react';
import { classes, useAppState } from '../shared.js';
import CourseSearch from './CourseSearch.jsx';
import CourseDetails from './CourseDetails.jsx';

export default function CourseList({ mode = 'page', kind = 'grades' }) {
  const state = useAppState();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({
    department: mode === 'picker' && kind === 'grades' ? 'all' : state.user?.department || 'all',
    year: 'all', semester: 'all', type: 'all',
  });
  const [selectedCode, setSelectedCode] = useState(null);
  const [selectedKey, setSelectedKey] = useState(null);
  useEffect(() => {
    if (!SWBOT.courses.pendingDetails) return;
    setSelectedCode(SWBOT.courses.pendingDetails);
    SWBOT.courses.pendingDetails = null;
  }, []);

  const { t, courseName, number, date, lang } = SWBOT.i18n;
  const cls = classes();
  const isPicker = mode === 'picker';
  const isSchedule = kind === 'schedule';
  const selectedList = isSchedule ? state.scheduleCourses : state.gradeCourses;

  if (isPicker) {
    const pickerFilters = { ...filters, semester: filters.semester };
    const candidates = SWBOT.api.courses().flatMap(course =>
      Object.hasOwn(selectedList, course.code) || !SWBOT.courses.search.matches(course, query)
        ? [] : SWBOT.courses.courseRows(course, pickerFilters));
    const filterSemesters = [...new Set(SWBOT.api.courses().flatMap(({ curricula }) =>
      curricula.map(({ semester }) => semester)).filter(Number.isFinite))].sort((a, b) => a - b);

    return (
      <form className={`academic-picker academic-picker--${kind}`} onSubmit={(event) => {
        event.preventDefault();
        const choice = candidates.find(item => item.key === event.currentTarget.elements.course.value);
        if (choice) SWBOT.courses.selectCourse(choice.course.code, kind, true, choice.curriculum);
      }}>
        <input type="search" value={query} className={cls.input} dir="auto"
          aria-label={t('courses.searchLabel')} placeholder={t('courses.searchPlaceholder')}
          onChange={(event) => setQuery(event.target.value)} />
        {isSchedule && <div className="academic-picker-filters">
          <label className="sr-only" htmlFor="picker-department">{t('schedule.departmentFilter')}</label>
          <select id="picker-department" className={cls.input} value={filters.department}
            aria-label={t('schedule.departmentFilter')} onChange={(event) => setFilters({ ...filters, department: event.target.value })}>
            <option value="all">{t('schedule.allDepartments')}</option>
            {SWBOT.user.Auth.departments.map((department) => <option key={department} value={department}>{t(`department.${department}`)}</option>)}
          </select>
          <label className="sr-only" htmlFor="picker-semester">{t('courses.filterSemester')}</label>
          <select id="picker-semester" className={cls.input} value={filters.semester}
            aria-label={t('courses.filterSemester')} onChange={(event) => setFilters({ ...filters, semester: event.target.value })}>
            <option value="all">{t('courses.allSemesters')}</option>
            {filterSemesters.map((semester) => <option key={semester} value={semester}>{t('academic.semester', { semester: number(semester) })}</option>)}
          </select>
        </div>}
        <div className="academic-picker-add">
          <label className="sr-only" htmlFor={`picker-${kind}-course`}>{t('courses.pickCourse')}</label>
          <select id={`picker-${kind}-course`} name="course" className={cls.input} disabled={!candidates.length} defaultValue="">
            <option value="">{t(candidates.length ? 'courses.pickCourse' : 'courses.noneMatching')}</option>
            {candidates.map(({ course, curriculum, key }) => <option key={key} value={key}>
              {course.code} · {courseName(course)} · {t('department.' + curriculum.department)} · {curriculum.academicYear}
            </option>)}
          </select>
          <button type="submit" className={cls.btn} disabled={!candidates.length}>
            {t(isSchedule ? 'courses.addToSchedule' : 'courses.addToGrades')}
          </button>
        </div>
      </form>
    );
  }

  const courses = SWBOT.api.courses().flatMap((course) => {
    if (!SWBOT.courses.search.matches(course, query)) return [];
    return SWBOT.courses.courseRows(course, filters);
  });
  const selection = courses.find(item => item.key === selectedKey);
  const programs = SWBOT.api.academicPrograms().filter((program) =>
    (filters.department === 'all' || program.department === filters.department) &&
    (filters.year === 'all' || program.academicYear === filters.year));

  return (
    <div className="academic-catalog">
      <h1 className={cls.h1}>{t('courses.title')}</h1>
      <CourseSearch value={query} filters={filters} onQuery={setQuery}
        onFilter={(name, value) => setFilters((previous) => ({ ...previous, [name]: value }))} />
      <div className="academic-catalog-sources">
        {programs.length > 0 && <>
          <p className={cls.muted}>{t('courses.cachedCatalog')}</p>
          <ul className="academic-catalog-source-list">{programs.map((program) => <li key={`${program.department}-${program.academicYear}`}>
            <a href={program.sourceUrl} target="_blank" rel="noopener noreferrer">
              {t(`department.${program.department}`)} · <bdi>{program.academicYear}</bdi>
            </a> · {t('courses.lastChecked', { date: date(program.retrievedAt) })}
          </li>)}</ul>
        </>}
      </div>
      {lang() !== 'he' && <p className="academic-translated-note">{t('courses.nameTranslation')}</p>}
      <div className="academic-catalog-body">
        <aside id="cp-details" className="academic-catalog-details" aria-label={t('courses.details')}>
          <CourseDetails courseCode={selectedKey && !selection ? null : selectedCode}
            curriculum={selection?.curriculum}
            onClose={() => {
              setSelectedKey(null);
              setSelectedCode(null);
              document.querySelector(`[data-details="${CSS.escape(selectedCode)}"]`)?.focus();
            }} />
        </aside>
        <section className="academic-catalog-results" aria-labelledby="cp-count">
          <h2 id="cp-count" className="academic-catalog-count" tabIndex="-1" aria-live="polite">
            {t('courses.resultCount', { count: number(courses.length) })}
          </h2>
          {!courses.length ? <p className="academic-empty">{t('courses.noneMatching')}</p> :
            <ul className="academic-course-list">{courses.map(({ course, curriculum, key }) => {
              const active = selectedKey ? key === selectedKey : course.code === selectedCode;
              const credits = curriculum.credits === null ? t('courses.unknown') : t('academic.credits', { credits: number(curriculum.credits) });
              const semester = curriculum.semester === null ? t('courses.unknown') : t('academic.semester', { semester: number(curriculum.semester) });
              return <li key={`${course.code}-${curriculum.department}-${curriculum.academicYear}`}
                className={`academic-course-row${active ? ' is-current' : ''}`}>
                <button type="button" data-details={course.code} className="academic-course-name"
                  aria-controls="cp-details" aria-current={active ? 'true' : undefined} onClick={() => {
                    setSelectedCode(course.code);
                    setSelectedKey(key);
                  }}>
                  <span className="academic-course-identity"><bdi dir="ltr">{course.code}</bdi>
                    <bdi>{courseName({ ...course, name: curriculum.name })}</bdi></span>
                  <span className="academic-course-meta">{t(`department.${curriculum.department}`)} · {curriculum.academicYear} · {semester}</span>
                </button>
                <div className="academic-course-facts"><span>{credits}</span>
                  {curriculum.elective !== null && <span className={`academic-course-type${curriculum.elective ? ' is-elective' : ''}`}>
                    {t(curriculum.elective ? 'academic.elective' : 'academic.required')}
                  </span>}
                </div>
                <div className="academic-course-actions">
                  {[
                    ['grades', state.gradeCourses, 'courses.addToGrades', 'courses.removeFromGrades'],
                    ['schedule', state.scheduleCourses, 'courses.addToSchedule', 'courses.removeFromSchedule'],
                  ].map(([action, picks, add, remove]) => {
                    const chosen = Object.hasOwn(picks, course.code);
                    return <button key={action} type="button" className="academic-action"
                      aria-pressed={chosen} onClick={() =>
                        SWBOT.courses.selectCourse(course.code, action, !chosen, curriculum)}>
                      <span className="academic-action-mark" aria-hidden="true">{chosen ? '✓' : '+'}</span>
                      {t(chosen ? remove : add)}
                    </button>;
                  })}
                </div>
              </li>;
            })}</ul>}
        </section>
      </div>
    </div>
  );
}
