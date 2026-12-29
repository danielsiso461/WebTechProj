import { useContext } from 'react';
import { displayAnnouncement } from '../services/announcementService.js';
import { ApiContext, TranslationContext, classes, useAppState } from '../shared.js';

export default function HomePage() {
  const state = useAppState();
  const api = useContext(ApiContext);
  const i18n = useContext(TranslationContext);
  const { t, number, date } = i18n;
  const cls = classes();
  const profile = state.user;
  const announcements = api.visibleAnnouncements().slice(0, 3);
  const shortcuts = [
    ['courses', 'home.findCourses'], ['grades', 'home.average'], ['chat', 'chat'],
    ['resources', 'home.resources'], ['profile', 'home.profile'],
  ];

  return (
    <div className="student-home">
      <div className="student-home__intro">
        <header className="student-home__greeting">
          <h1>{t('home.greeting', { name: `\u2068${profile?.name || t('home.guest')}\u2069` })}</h1>
          {profile?.role === 'student' && <ul className="student-home__context">
            <li>{t(`department.${profile.department}`)}</li>
            <li>{t('auth.yearValue', { number: number(profile.year) })}</li>
            <li>{t('auth.semesterValue', { number: number(profile.semester) })}</li>
          </ul>}
        </header>
        <section className="student-home__timetable" aria-labelledby="home-timetable-title">
          <h2 id="home-timetable-title">{t('schedule')}</h2>
          <p>{t('home.scheduleCount', { count: number(Object.keys(state.scheduleCourses).length) })}</p>
          <a href="#/schedule" className="student-text-link student-forward">{t('home.openSchedule')}</a>
        </section>
      </div>
      <div className="student-home__body">
        <section className="student-home__bulletin" aria-labelledby="home-bulletin-title">
          <header className="student-section-heading"><h2 id="home-bulletin-title">{t('home.latest')}</h2>
            <a href="#/announcements" className="student-text-link student-forward">{t('home.allAnnouncements')}</a></header>
          {announcements.length ? <ul className="student-home__updates">
            {announcements.map((announcement) => {
              const content = displayAnnouncement(announcement);
              return <li key={announcement.id}>
                <div className="student-home__update-meta">
                  <span dir="auto">{content.category}</span>
                  {announcement.date && <time dateTime={announcement.date}>{date(announcement.date)}</time>}
                  {announcement.priority === 'high' && <span>{t('announcement.priority.high')}</span>}
                  {content.source && <span>{content.source}</span>}
                </div>
                <h3 dir="auto" lang={content.language}>{content.title}</h3>
                <p dir="auto" lang={content.language}>{content.body}</p>
              </li>;
            })}
          </ul> : <p className={cls.muted}>{t('announcement.empty')}</p>}
        </section>
        <section className="student-home__shortcuts" aria-labelledby="home-shortcuts-title">
          <header className="student-section-heading"><h2 id="home-shortcuts-title">{t('home.shortcuts')}</h2></header>
          <ul>{shortcuts.map(([route, key]) => <li key={route}>
            <a className="student-forward" href={`#/${route}`}>{t(key)}</a>
          </li>)}</ul>
        </section>
      </div>
    </div>
  );
}
