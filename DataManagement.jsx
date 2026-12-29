import CourseEditor from './CourseEditor.jsx';
import { label } from './courseLabels.js';
import { adminLabel } from '../services/catalogService.js';
import { useEffect, useState } from 'react';
import { classes, useAppState } from '../shared.js';
import { verificationStatus } from '../services/adminService.js';

const verificationStatuses = ['verified-official', 'cached-official', 'supplemental', 'demonstration', 'unverified'];
const pageSize = 20;

export default function DataManagement() {
  const state = useAppState();
  const [editing, setEditing] = useState(null);
  const [saved, setSaved] = useState(false);
  const [filters, setFilters] = useState({ department: 'all', semester: 'all', year: 'all', status: 'all' });
  const [page, setPage] = useState(0);
  const [refreshProgram, setRefreshProgram] = useState('all');
  const [refreshAvailable, setRefreshAvailable] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState('');
  const [refreshResult, setRefreshResult] = useState(null);
  useEffect(() => {
    SWBOT.api.catalogRefreshAvailable().then(setRefreshAvailable);
  }, []);

  const { t, courseName, date, lang, number } = SWBOT.i18n;
  const cls = classes();
  const admin = SWBOT.user.Auth.currentUser()?.role === 'admin';
  const courses = SWBOT.api.courses();
  const programs = SWBOT.api.academicPrograms();
  const records = courses.flatMap((course) => course.curricula.map((record) => ({ course, record })));
  const semesters = [...new Set(records.map(({ record }) => record.semester).filter(Number.isFinite))].sort((a, b) => a - b);
  const years = [...new Set(programs.map((program) => program.academicYear))].sort().reverse();
  const filtered = records.filter(({ record }) =>
    (filters.department === 'all' || record.department === filters.department) &&
    (filters.semester === 'all' || String(record.semester) === filters.semester) &&
    (filters.year === 'all' || record.academicYear === filters.year) &&
    (filters.status === 'all' || verificationStatus(record) === filters.status));
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const visible = filtered.slice(Math.min(page, lastPage) * pageSize, (Math.min(page, lastPage) + 1) * pageSize);
  if (!admin) return null;
  const revision = SWBOT.api.catalogRevision();
  if (editing) return <CourseEditor {...editing} close={success => {
    setEditing(null);
    setSaved(success);
  }} />;

  return <div className="space-y-4">
    <p className={cls.muted}>{t('courses.cachedCatalog')}</p>
    <section className="admin-data space-y-3" aria-labelledby="admin-catalog-refresh-title">
      <h2 id="admin-catalog-refresh-title" className={cls.h2}>{t('catalogAdmin.refreshTitle')}</h2>
      <label htmlFor="admin-catalog-refresh-program">{t('catalogAdmin.refreshProgram')}
        <select id="admin-catalog-refresh-program" className={cls.input} value={refreshProgram}
          onChange={(event) => setRefreshProgram(event.target.value)} disabled={pending}>
          <option value="all">{t('courses.allDepartments')}</option>
          {programs.map((program) => <option key={program.department} value={program.department}>{t(`department.${program.department}`)}</option>)}
        </select>
      </label>
      <div id="admin-catalog-refresh-options" className="space-y-2">
        {refreshAvailable === null ? t('catalogAdmin.checking')
          : refreshAvailable ? <button id="admin-catalog-refresh" type="button" className={cls.btn}
            aria-controls="admin-catalog-confirm" aria-expanded={confirmOpen} disabled={pending}
            onClick={() => setConfirmOpen((open) => !open)}>{t('catalogAdmin.refresh')}</button>
            : <p className={cls.muted}>{t('catalogAdmin.unavailable')}</p>}
        {refreshAvailable && <form id="admin-catalog-confirm" hidden={!confirmOpen} className="admin-catalog-refresh-form"
          autoComplete="off" onSubmit={async (event) => {
            event.preventDefault();
            if (!admin || pending) return;
            setPending(true);
            setRefreshMessage('');
            setRefreshResult(null);
            const result = await SWBOT.api.refreshCatalog(refreshProgram, password);
            setPassword('');
            setPending(false);
            if (result.error) {
              setRefreshMessage(result.error === 'credential' ? 'catalogAdmin.badPassword'
                : result.error === 'busy' ? 'catalogAdmin.busy'
                  : result.error === 'disabled' ? 'catalogAdmin.unavailable' : 'catalogAdmin.failed');
            } else {
              setRefreshMessage('catalogAdmin.done');
              setRefreshResult(result);
            }
          }}>
          <label>{t('catalogAdmin.credential')}
            <input className={cls.input} name="password" type="password" autoComplete="off" autoCapitalize="off"
              maxLength="128" dir="ltr" required value={password} disabled={pending}
              onChange={(event) => setPassword(event.target.value)} />
          </label>
          <button type="submit" className={cls.btn} disabled={pending}>{t('catalogAdmin.confirmRefresh')}</button>
        </form>}
      </div>
      <p id="admin-catalog-status" role="status">
        {pending ? t('catalogAdmin.loading') : refreshMessage
          ? t(refreshMessage, refreshResult ? { count: number(refreshResult.count), date: date(refreshResult.retrievedAt) } : {}) : ''}
      </p>
      <h3 className="font-medium">{t('catalogAdmin.lastRetrieval')}</h3>
      <ul className="admin-catalog-programs">{SWBOT.api.catalogCoverage()
        .filter((program) => filters.department === 'all' || filters.department === program.department)
        .map((program) => <li key={`${program.department}-${program.academicYear}`}>
          <h4 className="font-semibold">{t(`department.${program.department}`)} · <bdi dir="ltr">{program.academicYear}</bdi></h4>
          <p className={cls.muted}>{t('courses.lastChecked', { date: program.retrievedAt ? date(program.retrievedAt) : t('courses.unknown') })}</p>
          <dl>{[
            ['report.courseCount', program.count], ['report.verifiedCount', program.verified],
            ['report.cachedCount', program.cached], ['report.unverifiedCount', program.unverified],
          ].map(([key, value]) => <div key={key}><dt>{t(key)}</dt><dd><bdi>{number(value)}</bdi></dd></div>)}</dl>
          <a className="underline" href={program.sourceUrl} target="_blank" rel="noopener noreferrer">{t('catalogAdmin.officialSource')}</a>
        </li>)}</ul>
    </section>
    <section className="space-y-3" aria-labelledby="admin-catalog-records">
      <h2 id="admin-catalog-records" className={cls.h2}>{t('catalogAdmin.records')}</h2>
      {saved && <p role="status">{label('saved')}</p>}
      {revision ? <button type="button" className={cls.btnGhost}
        onClick={() => setEditing({ initial: null, revision })}>{label('add')}</button> : <p>{label('unavailable')}</p>}
      <div className="admin-form-grid">
        {[
          ['department', 'courses.filterDepartment', [['all', t('courses.allDepartments')], ...programs.map(({ department }) => [department, t(`department.${department}`)])]],
          ['semester', 'courses.filterSemester', [['all', t('courses.allSemesters')], ...semesters.map((value) => [String(value), number(value)])]],
          ['year', 'courses.curriculumYear', [['all', t('courses.allCurriculumYears')], ...years.map((value) => [value, value])]],
          ['status', 'catalogAdmin.verification', [['all', t('catalogAdmin.allVerifications')], ...verificationStatuses.map((value) => [value, t(`catalogAdmin.status.${value}`)])]],
        ].map(([key, label, options]) => <label key={key}>{t(label)}
          <select className={cls.input} value={filters[key]} onChange={(event) => {
            setFilters({ ...filters, [key]: event.target.value });
            setPage(0);
          }}>{options.map(([value, title]) => <option key={value} value={value}>{title}</option>)}</select>
        </label>)}
      </div>
      {!visible.length ? <p className={cls.muted} role="status">{t('courses.noneMatching')}</p> : <>
        <p className={`mb-2 ${cls.muted}`} role="status">{t('catalogAdmin.range', {
          first: number(Math.min(page, lastPage) * pageSize + 1), last: number(Math.min((Math.min(page, lastPage) + 1) * pageSize, filtered.length)),
          total: number(filtered.length),
        })}</p>
        <ul className="space-y-2">{visible.map(({ course, record }) => {
          const name = courseName({ ...course, name: record.name });
          const observed = SWBOT.api.timetableObservation(course.code, record.department, record.academicYear);
          return <li key={`${course.code}-${record.department}-${record.academicYear}`} className="admin-data">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold"><bdi>{name}</bdi> <bdi dir="ltr" className={cls.muted}>{course.code}</bdi></h3>
              <span className="text-sm">{t(`catalogAdmin.status.${verificationStatus(record)}`)}</span>
            </div>
            <p className={`${cls.muted} text-sm`}>{t(`department.${record.department}`)} · <bdi dir="ltr">{record.academicYear}</bdi> ·
              {' '}{t('academic.creditsLabel')} {Number.isFinite(record.credits) ? number(record.credits) : t('courses.unknown')}</p>
            {lang() !== 'he' && name !== record.name && <p className={`${cls.muted} text-sm`}>{t('catalogAdmin.translation')}</p>}
            <p className="text-sm"><a className="underline" href={record.sourceUrl} target="_blank" rel="noopener noreferrer">{record.sourceUrl}</a></p>
            <p className="text-sm">{t('courses.lastChecked', { date: record.retrievedAt ? date(record.retrievedAt) : t('courses.unknown') })}</p>
            {record.adminEdited && <p>{adminLabel()}</p>}
            {revision && SWBOT.api.curriculum(course.code, record.department, record.academicYear) === record &&
              <button type="button" className={cls.btnGhost} onClick={() => setEditing({
                initial: SWBOT.api.editableCourse(course.code, record.department, record.academicYear), revision,
              })}>{label('edit')} · {course.code}</button>}
            <details><summary className="cursor-pointer">{t('catalogAdmin.fields')}</summary>
              <dl className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  [t('courses.curriculumYear'), record.academicYear], [t('academic.semesterLabel'), record.semester ?? t('courses.unknown')],
                  [t('courses.type'), record.elective === null ? t('courses.unknown') : t(record.elective ? 'academic.elective' : 'academic.required')],
                  [t('academic.lecture'), record.lecture ?? t('courses.unknown')], [t('academic.tutorial'), record.tutorial ?? t('courses.unknown')],
                  [t('academic.lab'), record.lab ?? t('courses.unknown')],
                  [t('courses.prerequisites'), record.timetable || record.prerequisites == null ? t('courses.unknown') : record.prerequisites.join(', ') || t('courses.noRequirements')],
                  [t('courses.corequisites'), record.timetable || record.corequisites == null ? t('courses.unknown') : record.corequisites.join(', ') || t('courses.noRequirements')],
                  [t('courses.lecturer'), (record.lecturers ?? course.lecturers).join(', ') || t('courses.unknown')],
                ].map(([label, value]) => <div key={label}><dt className="font-medium">{label}</dt><dd><bdi>{value}</bdi></dd></div>)}
              </dl>
              <p className="mt-2"><strong>{t('catalogAdmin.description')}</strong> <bdi>{record.description || t('courses.unknown')}</bdi></p>
              {record.requirementsText && <p><strong>{t('courses.requirementsText')}</strong> <bdi lang="he">{record.requirementsText}</bdi></p>}
              {observed && <p>{t('courses.timetableObservation')} · {date(observed.retrievedAt)} ·
                {' '}<a className="underline" href={observed.sourceUrl} target="_blank" rel="noopener noreferrer">{t('courses.timetableSource')}</a></p>}
            </details>
          </li>;
        })}</ul>
        {lastPage > 0 && <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={cls.btnGhost} disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>
            {t('catalogAdmin.previous')}</button>
          <button type="button" className={cls.btnGhost} disabled={page >= lastPage} onClick={() => setPage((value) => Math.min(lastPage, value + 1))}>
            {t('catalogAdmin.next')}</button>
        </div>}
      </>}
    </section>
    <section className="admin-data"><button id="data-reset" type="button" className={cls.btnGhost}
      onClick={() => {
        if (!admin || !window.confirm(t('admin.confirmReset'))) return;
        SWBOT.cache.reset();
        SWBOT.ui.toastMessage('admin.resetDone');
      }}>{t('admin.reset')}</button></section>
  </div>;
}
