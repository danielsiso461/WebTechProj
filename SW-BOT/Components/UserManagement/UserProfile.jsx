import { useState } from 'react';
import { classes, useAppState } from '../shared.js';

export default function UserProfile() {
  const state = useAppState();
  const [busy, setBusy] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [progressError, setProgressError] = useState('');
  const [preferencesError, setPreferencesError] = useState('');
  const { t, courseName, number } = SWBOT.i18n;
  const cls = classes();
  const auth = SWBOT.user.Auth;
  const profile = auth.currentUser();
  if (!profile) return null;

  const student = profile.role === 'student';
  const picked = student ? Object.entries(state.scheduleCourses) : [];
  const creditValues = picked.map(([code, { curriculumScope }]) => SWBOT.api.curriculum(
    code, curriculumScope?.department ?? profile.department, curriculumScope?.academicYear,
  )?.credits);
  const knownCredits = creditValues.filter(Number.isFinite);
  const credits = knownCredits.reduce((sum, value) => sum + value, 0);
  const academics = [
    ['auth.studentId', profile.studentId],
    ['auth.department', t(`department.${profile.department}`)],
    ['auth.year', t('auth.yearValue', { number: number(profile.year) })],
    ['auth.semester', t('auth.semesterValue', { number: number(profile.semester) })],
    ['auth.coursesPicked', number(picked.length)],
    ['auth.creditsPicked', knownCredits.length === creditValues.length
      ? number(credits) : t('progress.partialCredits', { credits: number(credits) })],
  ];
  const { progress = {}, preferences = {} } = student ? auth.academics() : {};
  const courses = student ? SWBOT.api.courses().filter((course) =>
    course.curricula?.some((record) => record.department === profile.department)) : [];
  const years = [...new Set(courses.flatMap(({ curricula }) => curricula
    .filter((record) => record.department === profile.department)
    .map((record) => record.academicYear).filter(Boolean)))].sort().reverse();
  const study = student ? auth.studyOptions(profile.department) : { years: [], semesters: [] };

  return (
    <div className="student-profile">
      <header className="student-profile__heading">
        <h1 className={cls.h1}>{t('auth.profileTitle')}</h1>
        {student && <p><bdi>{profile.name}</bdi></p>}
      </header>
      <div className="student-profile__summary">
        {student && <section className="student-profile__academics">
          <h2 className={cls.h2}>{t('auth.academicDetails')}</h2>
          <dl className="student-profile__details">{academics.map(([label, value], index) =>
            <div key={label}><dt>{t(label)}</dt><dd><bdi dir={index === 0 ? 'ltr' : 'auto'}>{value}</bdi></dd></div>)}</dl>
        </section>}
        <section className="student-profile__account">
          <h2 className={cls.h2}>{t('auth.account')}</h2>
          <dl className="student-profile__details">
            <div><dt>{t('auth.username')}</dt><dd><bdi>{profile.username}</bdi></dd></div>
            <div><dt>{t('auth.role')}</dt><dd>{t(student ? 'auth.studentRole' : 'auth.adminRole')}</dd></div>
          </dl>
          <button type="button" className={cls.btnGhost} onClick={() => auth.logout()}>{t('logout')}</button>
        </section>
      </div>
      {student && <>
        <section className="student-profile__panel">
          <h2 className={cls.h2}>{t('auth.editProfile')}</h2>
          <form noValidate onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            setBusy(true);
            const { error } = await auth.updateProfile(Object.fromEntries(new FormData(event.currentTarget)));
            setBusy(false);
            setProfileError(error || '');
            if (!error) SWBOT.ui.toastMessage('auth.profileSaved');
          }}>
            <div className="student-fields student-fields--pair">
              <label className="student-field">{t('auth.name')}<input name="name" required autoComplete="name"
                dir="auto" defaultValue={profile.name} className={cls.input} /></label>
              <label className="student-field">{t('auth.studentId')}<input name="studentId" required inputMode="numeric"
                dir="ltr" defaultValue={profile.studentId} className={cls.input} /></label>
              <label className="student-field">{t('auth.year')}<select name="year" defaultValue={profile.year} className={cls.input}>
                {study.years.map((year) => <option key={year} value={year}>{t('auth.yearValue', { number: number(year) })}</option>)}
              </select></label>
              <label className="student-field">{t('auth.semester')}<select name="semester" defaultValue={profile.semester} className={cls.input}>
                {study.semesters.map((semester) => <option key={semester} value={semester}>{t('auth.semesterValue', { number: number(semester) })}</option>)}
              </select></label>
            </div>
            <p role="alert" data-draft-message={profileError || undefined} className="student-form-error">
              {profileError ? t(profileError) : ''}
            </p>
            <div className="student-actions"><button className={cls.btn} type="submit">{t('auth.saveProfile')}</button></div>
          </form>
        </section>
        <section className="student-profile__panel">
          <h2 className={cls.h2}>{t('progress.title')}</h2>
          <p className="student-form-note">{t('progress.note')}</p>
          <form noValidate onSubmit={(event) => {
            event.preventDefault();
            const { code, status } = Object.fromEntries(new FormData(event.currentTarget));
            const { error } = auth.updateCourseProgress(code, status);
            setProgressError(error || '');
            if (!error && !SWBOT.studentStorage.enabled) SWBOT.ui.toastMessage('progress.saved');
          }}>
            <div className="student-fields student-fields--pair">
              <label className="student-field">{t('progress.courseCode')}
                <input name="code" type="text" inputMode="numeric" dir="ltr" list="progress-courses"
                  maxLength="8" className={cls.input} />
                <datalist id="progress-courses">{courses.map((course) => <option key={course.code} value={course.code}>
                  {courseName(course)}
                </option>)}</datalist>
              </label>
              <label className="student-field">{t('progress.result')}
                <select name="status" className={cls.input}>
                  {['completed', 'passed', 'failed'].map((status) =>
                    <option key={status} value={status}>{t(`progress.status.${status}`)}</option>)}
                </select>
              </label>
            </div>
            <p role="alert" data-draft-message={progressError || undefined} className="student-form-error">
              {progressError ? t(progressError) : ''}
            </p>
            <div className="student-actions"><button type="submit" disabled={busy} className={cls.btn}>{t('progress.saveResult')}</button></div>
          </form>
          {Object.keys(progress).length
            ? <ul className="student-profile__records">{Object.entries(progress).map(([code, status]) => {
              const course = SWBOT.api.course(code);
              return <li key={code}>
                <div><bdi className="student-course-code">{code}</bdi> <bdi>{courseName(course) || code}</bdi>
                  <div className="student-form-note">{t(`progress.status.${status}`)}</div></div>
                <button type="button" className={cls.btnGhost} aria-label={t('progress.removeCourse', { code })}
                  onClick={() => auth.updateCourseProgress(code, '')}>{t('progress.remove')}</button>
              </li>;
            })}</ul>
            : <p className="student-form-note student-profile__empty">{t('progress.empty')}</p>}
        </section>
        <section className="student-profile__panel">
          <h2 className={cls.h2}>{t('progress.preferences')}</h2>
          <form noValidate onSubmit={(event) => {
            event.preventDefault();
            const { error } = auth.updateAcademicPreferences(Object.fromEntries(new FormData(event.currentTarget)));
            setPreferencesError(error || '');
            if (!error && !SWBOT.studentStorage.enabled) SWBOT.ui.toastMessage('progress.saved');
          }}>
            <div className="student-fields student-fields--pair">
              <label className="student-field">{t('progress.year')}<select name="curriculumYear" defaultValue={preferences.curriculumYear || ''} className={cls.input}>
                <option value="">—</option>
                {years.map((year) => <option key={year} value={year}>{year}</option>)}
              </select></label>
              <label className="student-field">{t('progress.workload')}<input name="credits" type="number" min="0.5"
                max="60" step="any" defaultValue={preferences.credits ?? ''} className={cls.input} /></label>
              <label className="student-field student-field--full">{t('progress.interest')}<input name="interest"
                maxLength="100" dir="auto" defaultValue={preferences.interest || ''} className={cls.input} /></label>
            </div>
            <p role="alert" data-draft-message={preferencesError || undefined} className="student-form-error">
              {preferencesError ? t(preferencesError) : ''}
            </p>
            <div className="student-actions"><button type="submit" className={cls.btn}>{t('progress.savePreferences')}</button></div>
          </form>
        </section>
      </>}
    </div>
  );
}
