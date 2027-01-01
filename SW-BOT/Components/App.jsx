import { useState } from 'react';
import { useAppRoute, useAppState, useEscapeToClose, useSessionBody } from './shared.js';
import Login from './UserManagement/Login.jsx';
import Register from './UserManagement/Register.jsx';
import UserProfile from './UserManagement/UserProfile.jsx';
import CourseList from './Courses/CourseList.jsx';
import ScheduleBuilder from './Schedule/ScheduleBuilder.jsx';
import AverageCalculator from './Grades/AverageCalculator.jsx';
import ResourcesPage from './AcademicResources/ResourcesPage.jsx';
import AnnouncementList from './Announcements/AnnouncementList.jsx';
import Chat from './ChatBot/Chat.jsx';
import HomePage from './Home/HomePage.jsx';
import AdminDashboard from './Administration/AdminDashboard.jsx';
import DataManagement from './Administration/DataManagement.jsx';
import UsageStatistics from './Administration/UsageStatistics.jsx';
import ReportsExport from './Administration/ReportsExport.jsx';
import FeedbackManagement from './Administration/FeedbackManagement.jsx';
import LanguageSelector from './Localization/LanguageSelector.jsx';
import Toast from './Toast.jsx';

const studyRoutes = ['home', 'courses', 'schedule', 'grades'];
const supportRoutes = ['chat', 'resources', 'announcements'];

export default function App() {
  const state = useAppState();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const route = useAppRoute(state, setNavigationOpen);
  useEscapeToClose(navigationOpen, setNavigationOpen);
  useSessionBody(state.user);
  const { t } = SWBOT.i18n;
  const profile = SWBOT.user.Auth.currentUser();
  const view = {
    login: <Login />,
    register: <Register />,
    home: <HomePage />,
    courses: <CourseList />,
    schedule: <ScheduleBuilder />,
    grades: <AverageCalculator />,
    announcements: <AnnouncementList />,
    resources: <ResourcesPage />,
    profile: <UserProfile />,
    chat: <Chat />,
  };
  const adminView = route === 'admin' ? null : route === 'admin/academic' ? <DataManagement />
    : route === 'admin/analytics' ? <UsageStatistics />
      : route === 'admin/reports' ? <ReportsExport />
        : route === 'admin/feedback' ? <FeedbackManagement />
          : route === 'admin/announcements' ? <AnnouncementList editable />
            : route === 'admin/faq' || route === 'admin/forms' ? <ResourcesPage management={route.slice(6)} />
              : null;

  return (
    <>
      <a className="skip-link" href="#view" onClick={(event) => {
        event.preventDefault();
        document.getElementById('view')?.focus();
      }}>{t('app.skip')}</a>
      <header className="site-header">
        <div className="site-header-inner">
          <a href="#/home" className="site-brand">
            <img className="brand-mark" src="/assets/sw-bot-logo.svg" alt="" width="38" height="38" />
            <span className="brand-lockup">
              <strong lang="en" dir="ltr">SW-BOT</strong>
              <span>{t('app.brand')}</span>
            </span>
          </a>
          <div className="header-actions">
            {!profile && <nav id="guest-nav" aria-label={t('app.nav')}>{['login', 'register'].map((item) =>
              <a key={item} className="app-nav-link" href={`#/${item}`}
                aria-current={route === item ? 'page' : undefined}>{t(item)}</a>)}</nav>}
            {profile && <a href="#/profile" className="account-link" aria-label={t('app.openProfile', { name: profile.name })}
              aria-current={route === 'profile' ? 'page' : undefined}>
              <span className="account-mark" aria-hidden="true" /><bdi>{profile.name}</bdi>
            </a>}
            <LanguageSelector />
            <button id="nav-toggle" className="nav-toggle" type="button" aria-controls="sidebar" aria-expanded={navigationOpen}
              aria-label={t('app.nav')} onClick={() => setNavigationOpen((open) => !open)}>
              <span aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
      <div className="app-shell">
        <aside id="sidebar" className={`app-sidebar${navigationOpen ? ' is-open' : ''}`}>
          {profile && <nav aria-label={t('app.nav')} onClick={(event) => {
            if (event.target.closest('a[aria-current="page"]') && navigationOpen) {
              setNavigationOpen(false);
              document.getElementById('view')?.focus();
            }
          }}>
            <div className="nav-group"><p>{t('app.navStudy')}</p>{studyRoutes.map((item) =>
              <a key={item} className="app-nav-link" href={`#/${item}`}
                aria-current={route === item ? 'page' : undefined}>{t(item)}</a>)}</div>
            <div className="nav-group"><p>{t('app.navSupport')}</p>{supportRoutes.map((item) =>
              <a key={item} className="app-nav-link" href={`#/${item}`}
                aria-current={route === item ? 'page' : undefined}>{t(item)}</a>)}</div>
            {SWBOT.user.Auth.canAccess('admin') && <div className="nav-group"><p>{t('app.navAdmin')}</p>
              <a className="app-nav-link" href="#/admin" aria-current={route === 'admin' ? 'page' :
                route.startsWith('admin/') ? 'location' : undefined}>{t('admin')}</a></div>}
            <div className="nav-session">
              <a className="app-nav-link" href="#/profile" aria-current={route === 'profile' ? 'page' : undefined}>{t('profile')}</a>
              <button type="button" className="app-nav-link" onClick={() => SWBOT.user.Auth.logout()}>{t('logout')}</button>
            </div>
          </nav>}
        </aside>
        <div className="app-workspace">
          <main id="view" tabIndex="-1" data-route={route}>
            {route.startsWith('admin')
              ? <AdminDashboard activeRoute={route}>{adminView}</AdminDashboard>
              : view[route] || <Login />}
          </main>
          <footer className="site-footer">{t('app.footer')}</footer>
        </div>
      </div>
      <Toast />
    </>
  );
}
