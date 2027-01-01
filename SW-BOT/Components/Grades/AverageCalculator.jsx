import { classes, useAppState } from '../shared.js';
import CourseList from '../Courses/CourseList.jsx';
import GradeInput from './GradeInput.jsx';

export default function AverageCalculator() {
  const state = useAppState();
  const { t, number } = SWBOT.i18n;
  const cls = classes();
  const summary = SWBOT.grades.rules.summary();

  return <div className="academic-grades">
    <h1 className={cls.h1}>{t('grades.title')}</h1>
    <div className="academic-grades-layout">
      <section className="academic-grade-entry" aria-labelledby="academic-grades-title">
        <h2 id="academic-grades-title" className={cls.h2}>{t('grades.entries')}</h2>
        <CourseList mode="picker" kind="grades" />
        <GradeInput />
      </section>
      <section id="ac-summary" className="academic-grade-summary" aria-live="polite">
        <div className="academic-grade-average"><h2 className={cls.h2}>{t('grades.average')}</h2>
          <output className="academic-grade-value"><bdi>
            {summary.average === null ? '—' : number(summary.average, { maximumFractionDigits: 2 })}
          </bdi></output></div>
        <ul className="academic-grade-totals">
          <li>{t('grades.count', { count: number(summary.count) })}</li>
          <li>{t('grades.includedCredits', { credits: number(summary.credits) })}</li>
        </ul>
        <p className={cls.muted}>{t('grades.estimate')}</p>
      </section>
    </div>
  </div>;
}
