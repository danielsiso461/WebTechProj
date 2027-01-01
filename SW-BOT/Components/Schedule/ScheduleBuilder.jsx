import { classes, useAppState } from '../shared.js';
import CourseList from '../Courses/CourseList.jsx';
import CourseGroupSelector from './CourseGroupSelector.jsx';
import SchedulePDFExport from './SchedulePDFExport.jsx';

const PALETTE = ['sage', 'blue', 'sand', 'lilac', 'aqua', 'clay'];
const HOUR_PX = 48;

export default function ScheduleBuilder() {
  const state = useAppState();
  const { t, courseName, number } = SWBOT.i18n;
  const cls = classes();
  const meetings = SWBOT.schedule.rules.meetings(state.scheduleCourses);
  const conflicts = SWBOT.schedule.rules.conflicts(meetings);
  const conflicting = new Set(conflicts.flat());
  const hours = SWBOT.schedule.rules.weeklyHours(meetings);
  const codes = [...new Set(meetings.map(({ code }) => code))];
  const colors = new Map(codes.map((code, index) => [code, PALETTE[index % PALETTE.length]]));
  const { clock, laneSegments, meetingLabel, type } = SWBOT.schedule.display;
  const first = Math.min(8, ...meetings.map(({ start }) => Math.floor(start)));
  const last = Math.max(20, ...meetings.map(({ end }) => Math.ceil(end)));
  const days = [0, 1, 2, 3, 4, 5, 6].filter((day) => day < 5 || meetings.some((meeting) => meeting.day === day));
  const availableCredits = Object.entries(state.scheduleCourses).map(([code, selection]) => {
    const scope = selection.curriculumScope;
    const curriculum = SWBOT.api.curriculum(code, scope?.department ?? state.user?.department, scope?.academicYear);
    return curriculum ? curriculum.credits : scope ? null : SWBOT.api.course(code)?.credits;
  });
  const credits = availableCredits.filter(Number.isFinite).reduce((sum, value) => sum + value, 0);
  return <div className="academic-schedule">
    <div className="schedule-page-heading"><h1 className={cls.h1}>{t('schedule.title')}</h1>
      <div className="schedule-export"><SchedulePDFExport /></div></div>
    {meetings.length > 0 && (conflicts.length
      ? <div role="alert" className="schedule-status is-warning">
        <strong>{t('schedule.conflicts', { count: number(conflicts.length) })}</strong>
        <ul>{conflicts.map(([a, b], index) => <li key={`${a.code}-${b.code}-${index}`}>
          {t('schedule.conflict', {
            first: courseName(a), second: courseName(b), day: t(`academic.day.${a.day}`),
            time: clock(Math.max(a.start, b.start)),
          })}
        </li>)}</ul>
      </div> : <div className="schedule-status">{t('schedule.noConflicts')}</div>)}
    <div className="schedule-calendar">
      {meetings.length ? <>
        <div className="schedule-grid-scroll" tabIndex="0" role="region" aria-label={t('schedule.title')}>
          <div className="schedule-grid" style={{ '--schedule-days': days.length, '--schedule-hour': `${HOUR_PX}px` }}>
            <div className="schedule-grid-heading">{days.map((day) => <div key={day}>{t(`academic.day.${day}`)}</div>)}</div>
            <div className="schedule-grid-body" style={{ height: `${(last - first) * HOUR_PX}px` }}>
              <div className="schedule-hour-axis">{Array.from({ length: last - first }, (_, i) => first + i).map((hour) =>
                <div key={hour} className="schedule-hour" style={{ top: `${(hour - first) * HOUR_PX}px` }}>
                  <bdi dir="ltr">{clock(hour)}</bdi></div>)}</div>
              {days.map((day) => <div key={day} className="schedule-grid-day" role="group" aria-label={t(`academic.day.${day}`)}>
                {laneSegments(meetings.filter((entry) => entry.day === day)).flatMap(({ entries, width }) =>
                  entries.map(({ meeting, lane }) => {
                      const meetingType = type(meeting);
                    const conflict = conflicting.has(meeting);
                      const className = `schedule-session schedule-session--${colors.get(meeting.code)}${['lecture', 'tutorial', 'lab'].includes(meetingType) ? ` schedule-session--${meetingType}` : ''}${conflict ? ' is-conflicting' : ''}`;
                      const detail = `${courseName(meeting)} · ${clock(meeting.start)}–${clock(meeting.end)} · ${t(`academic.${meetingType}`)} · ${meetingLabel(meeting)}${conflict ? ` · ${t('schedule.conflictLabel')}` : ''}`;
                    return <details key={`${meeting.code}-${meeting.groupId || meeting.id}-${meeting.start}`}
                      className={className} style={{
                        top: `${(meeting.start - first) * HOUR_PX + 2}px`,
                        height: `${Math.max(12, (meeting.end - meeting.start) * HOUR_PX - 4)}px`,
                        insetInlineStart: `calc(${lane * 100 / width}% + 2px)`, width: `calc(${100 / width}% - 4px)`,
                      }}>
                      <summary aria-label={detail} title={detail}>
                        <span className="schedule-grid-session-name">
                          {conflict && <span className="schedule-conflict-mark" aria-hidden="true">!</span>}
                          <strong><bdi>{courseName(meeting)}</bdi></strong>
                        </span>
                        <span className="schedule-grid-session-time"><bdi dir="ltr">{clock(meeting.start)}–{clock(meeting.end)}</bdi></span>
                        <span className="schedule-grid-session-type">{t(`academic.${meetingType}`)}</span>
                      </summary>
                      <div className="schedule-grid-session-details"><p className="schedule-session-name"><bdi>{courseName(meeting)}</bdi></p>
                        <p>{t(`academic.${meetingType}`)} · {meetingLabel(meeting)}</p>
                        {conflict && <p className="schedule-conflict-label">{t('schedule.conflictLabel')}</p>}</div>
                    </details>;
                  }))}
              </div>)}
            </div>
          </div>
        </div>
        <div className="schedule-agenda">{[0, 1, 2, 3, 4, 5, 6].map((day) => {
          const dayMeetings = meetings.filter((meeting) => meeting.day === day).sort((a, b) => a.start - b.start);
          return dayMeetings.length > 0 && <section key={day}><h2>{t(`academic.day.${day}`)}</h2><ul>
            {dayMeetings.map((meeting) => <li key={`${meeting.code}-${meeting.id || meeting.groupId}-${meeting.start}`}
              className={`schedule-session schedule-session--${colors.get(meeting.code)}${conflicting.has(meeting) ? ' is-conflicting' : ''}`}>
              <strong className="schedule-session-name"><bdi>{courseName(meeting)}</bdi></strong>
              <p className="schedule-session-time"><bdi dir="ltr">{clock(meeting.start)}–{clock(meeting.end)}</bdi>
                {conflicting.has(meeting) && <span className="schedule-conflict-label">{t('schedule.conflictLabel')}</span>}</p>
              <p className="schedule-session-meta">{t(`academic.${type(meeting)}`)} · {meetingLabel(meeting)}</p>
            </li>)}
          </ul></section>;
        })}</div>
      </> : <p className="academic-empty">{t('schedule.empty')}</p>}
      <div className="schedule-totals">
        <p className="schedule-totals-credits">{t('schedule.selectedCredits', { credits: number(credits) })}</p>
        {availableCredits.some((value) => !Number.isFinite(value)) && <p className={cls.muted}>{t('schedule.unknownCredits')}</p>}
        {meetings.length > 0 && <>
          <p className={cls.muted}>{t('schedule.hoursByDay')}</p>
          <ul className="schedule-day-hours">{hours.flatMap((value, index) =>
            value || index < 5 ? [<li key={index}>{t('schedule.dailyHours', {
              day: t(`academic.day.${index}`), hours: number(value, { maximumFractionDigits: 2 }),
            })}</li>] : [])}</ul>
        </>}
      </div>
    </div>
    <div className="schedule-controls">
      <section className="schedule-pick" aria-labelledby="schedule-pick-title">
        <h2 id="schedule-pick-title" className={cls.h2}>{t('courses.pickCourse')}</h2>
        <CourseList mode="picker" kind="schedule" />
      </section>
      <section className="schedule-groups"><CourseGroupSelector /></section>
    </div>
  </div>;
}
