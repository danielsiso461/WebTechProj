import { classes, useAppState } from '../shared.js';

export default function GradeInput() {
  const state = useAppState();
  const { t, courseName, number } = SWBOT.i18n;
  const cls = classes();
  const grades = Object.entries(state.gradeCourses);
  if (!grades.length) return <p className="academic-empty">{t('grades.empty')}</p>;

  return <>
    <table className="academic-grade-table">
      <thead><tr>
        <th scope="col">{t('courses.name')}</th><th scope="col">{t('academic.creditsLabel')}</th>
        <th scope="col">{t('grades.grade')}</th><th scope="col"><span className="sr-only">{t('academic.remove')}</span></th>
      </tr></thead>
      <tbody>{grades.map(([code, entry]) => {
        const course = SWBOT.api.course(code);
        const name = course ? courseName(course) : code;
        const credits = SWBOT.grades.rules.creditsFor(course, entry);
        return <tr key={code}>
          <th scope="row"><bdi>{name}</bdi><small><bdi dir="ltr">{code}</bdi></small></th>
          <td><bdi>{SWBOT.grades.rules.validCredits(credits) ? number(credits) : t('courses.unknown')}</bdi></td>
          <td><input type="number" dir="ltr" min="0" max="100" step="any" data-grade={code}
            defaultValue={entry.grade ?? ''} aria-label={t('grades.label', { course: name })}
          className={cls.input} onBlur={(event) => {
            const input = event.currentTarget;
            const grade = input.value === '' ? null : input.valueAsNumber;
            if (input.validity.badInput || !SWBOT.grades.rules.setGrade(code, grade)) {
              input.value = state.gradeCourses[code]?.grade ?? '';
              SWBOT.ui.toastMessage('grades.invalid');
            }
          }} /></td>
          <td><button type="button" className="academic-remove" aria-label={t('grades.removeCourse', { course: name })}
            onClick={() => SWBOT.grades.rules.setPick(code, false)}>{t('academic.remove')}</button></td>
        </tr>;
      })}</tbody>
    </table>
    <button type="button" className={`${cls.btnGhost} academic-clear`}
      onClick={() => SWBOT.grades.rules.clear()}>{t('grades.clear')}</button>
  </>;
}
