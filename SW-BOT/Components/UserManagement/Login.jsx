import { useState } from 'react';
import { useAppState, classes } from '../shared.js';

export default function Login() {
  const state = useAppState();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { t } = SWBOT.i18n;
  const cls = classes();

  return (
    <div className="student-signin">
      <aside className="student-signin__context">
        <div className="student-signin__identity">
          <img className="student-auth-logo" src="/assets/sw-bot-logo.svg" width="56" height="56" alt="" />
          <p className="student-signin__college">{t('auth.college')}</p>
        </div>
        <p className="student-signin__welcome">{t('auth.workspace')}</p>
        <p className="student-signin__description">{t('auth.workspaceDescription')}</p>
        <div className="student-signin__illustration" aria-hidden="true">
          <div className="student-signin__calendar"><span /><span /><span /></div>
          <div className="student-signin__notes"><span /><span /><span /></div>
        </div>
      </aside>
      <div className="student-signin__main">
        <h1 className={cls.h1}>{t('auth.loginTitle')}</h1>
        <form className="student-fields" noValidate onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          const result = await SWBOT.user.Auth.login(username, password);
          setBusy(false);
          if (result.error) {
            setError(result.error);
            return;
          }
          SWBOT.ui.toastMessage('auth.welcome', { name: result.profile.name });
          location.hash = result.profile.role === 'admin' ? '#/admin' : '#/home';
        }}>
          <label className="student-field">{t('auth.username')}
            <input type="text" autoComplete="username" dir="auto" required className={cls.input}
              value={username} onChange={(event) => setUsername(event.target.value)} aria-describedby="login-error" />
          </label>
          <div className="student-field">
            <div className="student-field__heading">
              <label htmlFor="login-password">{t('auth.password')}</label>
              <button type="button" className="student-text-button" aria-controls="login-password"
                aria-pressed={visible} onClick={() => setVisible((shown) => !shown)}>
                {t(visible ? 'auth.hidePassword' : 'auth.showPassword')}
              </button>
            </div>
            <input id="login-password" type={visible ? 'text' : 'password'} autoComplete="current-password"
              dir="ltr" required className={cls.input} value={password}
              onChange={(event) => setPassword(event.target.value)} aria-describedby="login-error" />
          </div>
          <p id="login-error" role="alert" className="student-form-error">{error ? t(error) : ''}</p>
          <button className={`${cls.btn} student-signin__submit`} type="submit" disabled={busy}>{t('auth.signIn')}</button>
        </form>
        <a href="#/register" className="student-text-link student-signin__register">{t('auth.createAccount')}</a>
        <p className="student-form-note">{t(SWBOT.studentStorage.enabled ? 'auth.storageNotice' : 'auth.demoNotice')}</p>
      </div>
    </div>
  );
}
