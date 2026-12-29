import { adminLabel } from '../services/catalogService.js';
import { useState } from 'react';
import { classes, useAppState } from '../shared.js';

export default function CourseGroupSelector() {
  const state = useAppState();
  const [error, setError] = useState('');
  const { t, courseName } = SWBOT.i18n;
  const cls = classes();
  const entries = Object.entries(state.scheduleCourses);
  const rules = SWBOT.schedule.rules;
  const display = SWBOT.schedule.display;
  const groupsByCourse = entries.map(([code, selection]) => ({
    code, selection, course: SWBOT.api.course(code),
    groups: rules.groupsFor(code, selection).filter((group) => group.meetings.length),
  }));

  return <>
    <h2 className={cls.h2}>{t('schedule.chooseGroups')}</h2>
    {!entries.length ? <p className={cls.muted}>{t('schedule.noCourses')}</p> : <>
      <ul className="schedule-groups-list">{groupsByCourse.map(({ code, selection, course, groups }) => {
        const name = course ? courseName(course) : code;
        const groupKinds = ['bundle', ...rules.types].map((type) => ({
          type,
          items: groups.filter((group) => rules.groupType(group) === type),
        })).filter(({ items }) => items.length);
        return <li key={code} className="schedule-group">
          <div className="schedule-group-heading"><h3><bdi>{name}</bdi> <small><bdi dir="ltr">{code}</bdi></small></h3>
            <button type="button" className="academic-remove" onClick={() => rules.setPick(code, false)}>{t('academic.remove')}</button>
          </div>
          {!groups.some((group) => group.verificationStatus === 'public-timetable') && <p className={cls.muted}>{t('schedule.noOfficialGroups')}</p>}
          {!selection.manualMeetings.length && !groups.some((group) => selection.groupIds.includes(group.id)) &&
            <p className="schedule-pending">{t('schedule.pending')}</p>}
          {groupKinds.map(({ type, items }) => {
            const label = type === 'bundle' ? t('schedule.groupBundle') : t(`academic.${type}`);
            const selected = items.find((group) => selection.groupIds.includes(group.id))?.id || '';
            return <label key={type} className="schedule-group-field">{label}
              <select className={cls.input} aria-label={t('schedule.groupTypeLabel', { course: name, type: label })}
                value={selected} onChange={(event) => rules.setGroup(code, type, event.target.value)}>
                <option value="">{t('schedule.chooseGroup')}</option>
                {items.map((group) => <option key={group.id} value={group.id}>
                  {[group.label ?? display.group(group.id), group.meetings.map((meeting) => display.meeting(meeting, true)).join(' · '),
                    group.verificationStatus === 'admin' ? adminLabel() : group.verificationStatus === 'public-timetable' ? t('courses.timetableSource') : t('academic.demoData')].filter(Boolean).join(' · ')}
                </option>)}
              </select>
            </label>;
          })}
          <details className="schedule-manual" open={Boolean(selection.manualMeetings.length)}>
            <summary className="schedule-manual-summary">{t('schedule.manualEntry')}</summary>
            <p className={cls.muted}>{t('schedule.manualNotice')}</p>
            <ul>{selection.manualMeetings.map((entry) => <li className="schedule-manual-row" key={entry.id}>
              <span>{display.meeting(entry, true)}</span>
              <button type="button" className="academic-remove" onClick={() => rules.removeManual(code, entry.id)}>
                {t('academic.remove')}
              </button>
            </li>)}</ul>
            <form className="schedule-manual-form" onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              const valid = rules.addManual(code, {
                day: Number(formData.get('day')), typeId: formData.get('type'),
                start: formData.get('start'), end: formData.get('end'),
              });
              if (!valid) {
                setError('schedule.invalidTimes');
                return;
              }
              setError('');
              event.currentTarget.reset();
            }}>
              <div className="schedule-manual-fields">
                <label className="text-sm">{t('schedule.day')}<select name="day" className={cls.input}>
                  {rules.days.map((day) => <option key={day} value={day}>{t(`academic.day.${day}`)}</option>)}
                </select></label>
                <label className="text-sm">{t('schedule.meetingType')}<select name="type" className={cls.input}>
                  {rules.types.map((type) => <option key={type} value={type}>{t(`academic.${type}`)}</option>)}
                </select></label>
                <label className="text-sm">{t('schedule.start')}<input name="start" type="time" dir="ltr" required className={cls.input} /></label>
                <label className="text-sm">{t('schedule.end')}<input name="end" type="time" dir="ltr" required className={cls.input} /></label>
              </div>
              {error && <p className="student-form-error" role="alert">{t(error)}</p>}
              <button type="submit" className={cls.btnGhost}>{t('schedule.addMeeting')}</button>
            </form>
          </details>
        </li>;
      })}</ul>
      <button type="button" className={`${cls.btnGhost} academic-clear`} onClick={() => rules.clear()}>
        {t('schedule.clear')}
      </button>
    </>}
  </>;
}
