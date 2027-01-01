import { adminGroups, adminLabel } from '../services/catalogService.js';
import TimetableRules from './TimetableRules.jsx';
import { useAppState, classes } from '../shared.js';

export default function CourseDetails({ courseCode, curriculum, onClose }) {
  const state = useAppState();
  const { t, courseName, date } = SWBOT.i18n;
  const cls = classes();
  const course = courseCode && SWBOT.api.course(courseCode);
  if (!course) return <div className="academic-details-placeholder">
    <h2 className={cls.h2}>{t('courses.details')}</h2><p className={cls.muted}>{t('courses.pickDetails')}</p>
  </div>;

  const department = state.user?.department;
  const year = state.user?.role === 'student' ? SWBOT.user.Auth.academics().preferences.curriculumYear : null;
  const selected = curriculum || SWBOT.api.curriculum(courseCode, department, year);
  if (!selected) return <p role="status">{t('recommend.noCatalog')} {t('recommend.confirm')}</p>;
  const selectedGrades = Object.hasOwn(state.gradeCourses, courseCode);
  const selectedSchedule = Object.hasOwn(state.scheduleCourses, courseCode);
  const groups = SWBOT.api.groups(courseCode, selected.department, selected.academicYear);
  const listing = course.publicListing;
  const terms = selected.adminSections ? [] : ['א', 'ב', 'קיץ'].filter(term =>
    SWBOT.api.timedSections(courseCode, selected.department, selected.academicYear, term).length > 0);
  const publicGroups = selected.adminSections ? adminGroups(selected) : SWBOT.api.publicGroups(courseCode, selected.department, selected.academicYear);
  const observation = SWBOT.api.timetableObservation(courseCode, selected.department, selected.academicYear);

  return (
    <div className="academic-details-heading">
      <p className="academic-course-meta"><bdi dir="ltr">{course.code}</bdi> · {t(`department.${selected.department}`)} · <bdi>{selected.academicYear}</bdi></p>
      <div className="academic-details-title">
        <h2 id="cp-details-heading" tabIndex="-1" className={cls.h2}><bdi>{courseName({ ...course, name: selected.name })}</bdi></h2>
        <button type="button" className="academic-details-close" onClick={onClose}>{t('courses.closeDetails')}</button>
      </div>
      <div className="academic-course-actions">
        {[['grades', selectedGrades, 'courses.addToGrades', 'courses.removeFromGrades'],
          ['schedule', selectedSchedule, 'courses.addToSchedule', 'courses.removeFromSchedule']].map(([kind, active, add, remove]) =>
          <button key={kind} type="button" className="academic-action" aria-pressed={active}
            onClick={() => SWBOT.courses.selectCourse(courseCode, kind, !active, selected)}>
            <span className="academic-action-mark" aria-hidden="true">{active ? '✓' : '+'}</span>{t(active ? remove : add)}
          </button>)}
      </div>
      <dl className="academic-detail-facts">
        <div><dt>{t('academic.semesterLabel')}</dt><dd>{SWBOT.courses.displayCourseValue(selected.semester)}</dd></div>
        <div><dt>{t('courses.type')}</dt><dd>{selected.elective === null ? t('courses.unknown') : t(selected.elective ? 'academic.elective' : 'academic.required')}</dd></div>
        <div><dt>{t('academic.creditsLabel')}</dt><dd>{SWBOT.courses.displayCourseValue(selected.credits)}</dd></div>
        <div className="academic-detail-wide"><dt>{t('courses.weeklyHours')}</dt><dd>
          {['lecture', 'tutorial', 'lab'].map((type) => t('academic.meetingHours', {
            type: t(`academic.${type}`), hours: SWBOT.courses.displayCourseValue(selected[type]),
          })).join(' · ')}
        </dd></div>
      </dl>
      {selected.description && <section className="academic-detail-section"><h3>{t('courses.description')}</h3>
        <p lang="he" dir="rtl">{selected.description}</p></section>}
      <section className="academic-detail-section"><h3>{t('courses.requirements')}</h3>
        <TimetableRules evidence={selected.timetable} />
        <dl className="academic-detail-facts">
          <div><dt>{t('courses.prerequisites')}</dt><dd><bdi>{SWBOT.courses.displayRequirements(selected.timetable ? null : selected.prerequisites)}</bdi></dd></div>
          <div><dt>{t('courses.corequisites')}</dt><dd><bdi>{SWBOT.courses.displayRequirements(selected.timetable ? null : selected.corequisites)}</bdi></dd></div>
          {selected.requirementsText && <div className="academic-detail-wide"><dt>{t('courses.requirementsText')}</dt>
            <dd lang="he" dir="rtl">{selected.requirementsText}</dd></div>}
        </dl>
      </section>
      {selected.adminEdited ? <p className="academic-detail-source">{adminLabel()} · {date(selected.retrievedAt)}
        {selected.lecturers?.length > 0 && <> · {selected.lecturers.join(', ')}</>}
      </p> : <p className="academic-detail-source"><a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer">{t('courses.officialSource')}</a>
        {selected.retrievedAt && <> · {t('courses.lastChecked', { date: date(selected.retrievedAt) })}</>}</p>}
      {terms.length > 0 && <p className="academic-detail-source">
        <a href="https://info.braude.ac.il/yedion/fireflyweb.aspx?prgname=Enter_Search" target="_blank" rel="noopener noreferrer">
          {t('recommend.listing', { year: listing.academicYear, terms: terms.join(', '), date: date(listing.retrievedAt) })}
        </a>
      </p>}
      {publicGroups.length > 0 && <details className="academic-detail-observations">
        <summary>{selected.adminSections ? adminLabel() : t('courses.timetableSource')}</summary>
        <ul>{publicGroups.map(group => <li key={group.id}>
          <bdi>{group.label}</bdi> · {group.meetings.map(entry => SWBOT.schedule.display.meeting(entry, true)).join(' · ')}
        </li>)}</ul>
      </details>}
      {observation && <details className="academic-detail-observations">
        <summary className="cursor-pointer font-medium">{t('courses.timetableObservation')} · {date(observation.retrievedAt)}</summary>
        <p className={`${cls.muted} mt-2`}>{t('courses.observationNote')}</p>
        <ul className="my-2 space-y-1">{observation.sections.map((section) => <li key={section.sectionId}>
          <bdi dir="ltr">{section.sectionId}</bdi> · {t(`academic.${section.type}`)} ·
          {' '}{t('academic.semester', { semester: SWBOT.i18n.number(section.semester) })} ·
          {section.meetings.map((entry) => `${t(`academic.day.${entry.day}`)} ${entry.start}–${entry.end}`).join(' · ')}
        </li>)}</ul>
        <a className="underline" href={observation.sourceUrl} target="_blank" rel="noopener noreferrer">{t('courses.timetableSource')}</a>
      </details>}
      <section className="academic-detail-section">
        <h3>{t('courses.groups')}{groups.length ? <> <span>({t('academic.demoData')})</span></> : null}</h3>
        <p className={cls.muted}>{t(publicGroups.length ? 'recommend.confirm' : 'courses.noOfficialGroups')}</p>
        {groups.length > 0 && <ul className="academic-detail-groups">{groups.map((group) => <li key={group.id}>
          <span className="font-medium">{SWBOT.schedule.display.group(group.id)}</span> · {t('courses.lecturer')}: <bdi>{group.lecturer}</bdi><br />
          <span className="text-slate-600">{group.meetings.map((meeting) => SWBOT.schedule.display.meeting(meeting, true)).join(' · ') || t('academic.noScheduledMeetings')}</span>
        </li>)}</ul>}
      </section>
    </div>
  );
}
