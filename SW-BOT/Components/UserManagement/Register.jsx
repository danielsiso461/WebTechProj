import { useState } from 'react';
import { useAppState, classes } from '../shared.js';

export default function Register() {
  const state = useAppState();
  const [department, setDepartment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const { t } = SWBOT.i18n;
  const cls = classes();
  const auth = SWBOT.user.Auth;
  const options = auth.studyOptions(department);

  const years = options.years;
  const semesters = options.semesters;

  return (
    <div className="student-registration">
      <header className="student-registration__heading">
        <img className="student-auth-logo" src="/assets/sw-bot-logo.svg" width="56" height="56" alt="" />
        <div><h1 className={cls.h1}>{t('auth.registerTitle')}</h1><p className="student-form-note">{t(SWBOT.studentStorage.enabled ? 'auth.storageNotice' : 'auth.temporaryNotice')}</p></div>
      </header>
      <form className="student-registration__form" noValidate onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        if (busy) return;
        setBusy(true);
        const result = await auth.register(Object.fromEntries(new FormData(form)));
        setBusy(false);
        if (result.error) {
          const fieldMap = {
            'auth.error.username': 'username', 'auth.error.reserved': 'username', 'auth.error.duplicate': 'username',
            'auth.error.passwordLength': 'password', 'auth.error.passwordMatch': 'confirmPassword',
            'auth.error.studentId': 'studentId', 'auth.error.study': 'department',
          };
          const field = result.error === 'auth.error.required'
            ? [...form.elements].find((item) => item.required && !item.value.trim())?.name
            : fieldMap[result.error] || '';
          setInvalidField(field);
          setError(result.error);
          form.elements.namedItem(field)?.focus();
          return;
        }
        SWBOT.ui.toastMessage('auth.registered');
        location.hash = '#/login';
      }} onChange={() => setError('')}>
        <fieldset className="student-registration__group"><legend>{t('auth.personalDetails')}</legend>
          <div className="student-fields student-fields--pair">
            <label className="student-field">{t('auth.name')}<input name="name" autoComplete="name" dir="auto"
              required className={cls.input} aria-invalid={invalidField === 'name' || undefined} /></label>
            <label className="student-field">{t('auth.studentId')}<input name="studentId" inputMode="numeric"
              dir="ltr" required className={cls.input} aria-invalid={invalidField === 'studentId' || undefined} /></label>
          </div>
        </fieldset>
        <fieldset className="student-registration__group"><legend>{t('auth.academicDetails')}</legend>
          <div className="student-fields student-fields--pair">
            <label className="student-field student-field--full">{t('auth.department')}
              <select name="department" required className={cls.input} value={department}
                aria-invalid={invalidField === 'department' || undefined} onChange={(event) => setDepartment(event.target.value)}>
                <option value="">{t('auth.selectDepartment')}</option>
                {auth.departments.map((id) => <option key={id} value={id}>{t(`department.${id}`)}</option>)}
              </select>
            </label>
            <label className="student-field">{t('auth.year')}<select name="year" required className={cls.input}>
              <option value="">{t('auth.selectYear')}</option>
              {years.map((value) => <option key={value} value={value}>{t('auth.yearValue', { number: SWBOT.i18n.number(value) })}</option>)}
            </select></label>
            <label className="student-field">{t('auth.semester')}<select name="semester" required className={cls.input}>
              <option value="">{t('auth.selectSemester')}</option>
              {semesters.map((value) => <option key={value} value={value}>{t('auth.semesterValue', { number: SWBOT.i18n.number(value) })}</option>)}
            </select></label>
          </div>
        </fieldset>
        <fieldset className="student-registration__group"><legend>{t('auth.account')}</legend>
          <div className="student-fields student-fields--pair">
            <label className="student-field student-field--full">{t('auth.username')}<input name="username" autoComplete="username"
              dir="auto" required className={cls.input} aria-invalid={invalidField === 'username' || undefined} /></label>
            <label className="student-field">{t('auth.password')}<input name="password" type="password"
              autoComplete="new-password" dir="ltr" required minLength="6" className={cls.input}
              aria-invalid={invalidField === 'password' || undefined} /></label>
            <label className="student-field">{t('auth.confirmPassword')}<input name="confirmPassword" type="password"
              autoComplete="new-password" dir="ltr" required minLength="6" className={cls.input}
              aria-invalid={invalidField === 'confirmPassword' || undefined} /></label>
          </div>
        </fieldset>
        <p id="register-error" role="alert" data-draft-message={error || undefined} className="student-form-error">{error ? t(error) : ''}</p>
        <div className="student-actions"><button className={cls.btn} type="submit" disabled={busy}>{t('auth.register')}</button>
          <a href="#/login" className="student-text-link">{t('auth.backToLogin')}</a></div>
      </form>
    </div>
  );
}
