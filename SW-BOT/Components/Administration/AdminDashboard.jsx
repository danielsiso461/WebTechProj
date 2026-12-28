import { classes, useAppState } from '../shared.js';

const adminLinks = [
  ['admin', 'overview'], ['admin/announcements', 'announcements'], ['admin/faq', 'faq'],
  ['admin/forms', 'forms'], ['admin/academic', 'academic'], ['admin/feedback', 'feedback'],
  ['admin/analytics', 'analytics'], ['admin/reports', 'reports'],
];

export default function AdminDashboard({ activeRoute = 'admin', children }) {
  const state = useAppState();
  const { t, number, date } = SWBOT.i18n;
  const cls = classes();
  const admin = SWBOT.user.Auth.canAccess('admin');
  if (!admin) return null;
  const stats = SWBOT.cache.usageStats();
  const programs = SWBOT.api.catalogCoverage();
  const announcements = SWBOT.api.managedAnnouncements();
  const courses = SWBOT.api.courses();
  const panelTitle = adminLinks.find(([route]) => route === activeRoute)?.[1] || 'overview';

  return <div className="information-page admin-portal">
    <header className="information-heading">
      {activeRoute !== 'admin' && <p className="admin-portal-parent">{t('admin.title')}</p>}
      <h1 className={cls.h1}>{t(`admin.portal.${panelTitle}`)}</h1>
    </header>
    <nav className="admin-portal-nav" aria-label={t('admin.portal.navigation')}>
      {adminLinks.map(([route, label]) => <a key={route} href={`#/${route}`}
        aria-current={route === activeRoute ? 'page' : undefined}>{t(`admin.portal.${label}`)}</a>)}
    </nav>
    <div id="admin-panel" className="admin-portal-panel">
      {children || <div className="admin-overview">
        <section className={cls.card}><h2 className={cls.h2}>{t('admin.overview.activity')}</h2>
          <dl className="admin-metrics">{[
            ['conversations', stats.conversations], ['questions', stats.chatMessages],
            ['feedback', stats.helpful + stats.unhelpful + stats.ratingsCount], ['rating', stats.averageRating],
            ['positiveShare', stats.helpful + stats.unhelpful
              ? number(stats.helpful / (stats.helpful + stats.unhelpful), { style: 'percent' }) : null],
          ].map(([key, value]) => <div key={key}><dt>{t(`admin.overview.${key}`)}</dt>
            <dd>{value === null ? '—' : typeof value === 'string' ? value : number(value, { maximumFractionDigits: 2 })}</dd>
          </div>)}</dl>
          <div className="admin-actions"><a className={cls.btnGhost} href="#/admin/analytics">{t('admin.portal.analytics')}</a>
            <a className={cls.btnGhost} href="#/admin/feedback">{t('admin.portal.feedback')}</a>
            <a className={cls.btnGhost} href="#/admin/reports">{t('admin.portal.reports')}</a></div>
        </section>
        <section className={cls.card}><h2 className={cls.h2}>{t('admin.overview.content')}</h2>
          <dl className="admin-metrics">{[
            ['activeAnnouncements', announcements.filter((item) => SWBOT.api.announcementStatus(item) === 'active').length],
            ['publishedFaq', SWBOT.api.managedFAQs().filter((item) => item.published).length],
            ['forms', SWBOT.api.managedForms().filter((item) => item.published).length], ['courses', courses.length],
          ].map(([key, value]) => <div key={key}><dt>{t(`admin.overview.${key}`)}</dt><dd>{number(value)}</dd></div>)}</dl>
          <div className="admin-actions">{[
            ['admin/announcements', 'announcements'], ['admin/faq', 'faq'], ['admin/forms', 'forms'],
          ].map(([route, label]) => <a key={route} className={cls.btnGhost} href={`#/${route}`}>{t(`admin.portal.${label}`)}</a>)}</div>
        </section>
        <section className="admin-overview-trends space-y-3"><h2 className={cls.h2}>{t('admin.overview.analytics')}</h2>
          <p className={cls.muted}>{t('admin.activity.scope')}</p>
          <ul className="admin-metrics">{Object.entries(stats.questionsByDate).slice(-7).map(([day, value]) =>
            <li key={day}>{date(day)} · {number(value)}</li>)}</ul>
        </section>
        <section className={`${cls.card} admin-overview-catalog`}><h2 className={cls.h2}>{t('admin.overview.coverage')}</h2>
          <p className={cls.muted}>{t('admin.overview.coveragePartial')}</p>
          <dl className="admin-metrics">{programs.map((program) => <div key={`${program.department}-${program.academicYear}`}>
            <dt>{t(`department.${program.department}`)} · <bdi>{program.academicYear}</bdi></dt><dd>{number(program.count)}</dd>
          </div>)}</dl>
          <div className="admin-actions"><a className={cls.btnGhost} href="#/admin/academic">{t('admin.portal.academic')}</a>
            <p className={cls.muted}>{t('admin.overview.lastRefresh')} · {date(programs.map((item) => item.retrievedAt).filter(Boolean).sort().at(-1)) || t('admin.overview.noDate')}</p>
          </div>
        </section>
      </div>}
    </div>
  </div>;
}
