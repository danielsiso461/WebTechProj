import { useState } from 'react';
import { classes, useAppState } from '../shared.js';
import {
  downloadCsv, getAnalyticsFilters, REPORT_FILENAMES, REPORT_TYPES, reportRows,
} from '../services/adminService.js';

const departments = ['softwareEngineering', 'computerScience', 'informationSystems'];
const activityReports = ['usage', 'feedback', 'ratings', 'topics', 'departments'];

export default function ReportsExport() {
  const state = useAppState();
  const [selection, setSelection] = useState({ type: 'usage', start: '', end: '', department: '', topic: '', mode: '', kind: '' });
  const [message, setMessage] = useState('');
  const [printing, setPrinting] = useState(false);
  const { t, date } = SWBOT.i18n;
  const cls = classes();
  const admin = SWBOT.user.Auth.currentUser()?.role === 'admin';
  const activity = activityReports.includes(selection.type);
  const departmentOptions = [
    '', ...departments,
    ...(selection.type === 'announcements' ? ['all'] : []),
    ...(activity ? ['unknown'] : []),
  ];
  const reportFilters = Object.fromEntries(Object.entries(selection).filter(([key]) => key !== 'type'));
  const printRows = reportRows('usage', reportFilters);
  if (!admin) return null;

  return <div className="information-page admin-reports">
    <div className="admin-reports-screen">
      <form className="admin-statistics admin-report-form" onChange={(event) => {
        const data = Object.fromEntries(new FormData(event.currentTarget));
        setSelection((previous) => ({ ...previous, ...data }));
        setMessage('');
        setPrinting(false);
      }} onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const end = form.elements.end;
        end.setCustomValidity(selection.start && selection.end && selection.start > selection.end
          ? t('report.invalidRange') : '');
        if (!form.reportValidity()) return;
        const rows = reportRows(selection.type, reportFilters);
        if (rows.length <= 1) setMessage(t('report.empty'));
        downloadCsv(REPORT_FILENAMES[selection.type], rows);
      }}>
        <div className="admin-report-fields">
          <label>{t('report.type')}<select className={cls.input} name="type" value={selection.type}>
            {REPORT_TYPES.map((type) => <option key={type} value={type}>{t(`report.${type}`)}</option>)}
          </select></label>
          <label>{t('auth.department')}<select className={cls.input} name="department" value={selection.department}>
            {departmentOptions.map((value) => <option key={value} value={value}>
              {value ? value === 'all' ? t('report.allAudience')
                : value === 'unknown' ? t('report.unknownDepartment') : t(`department.${value}`)
                : t('report.allDepartments')}
            </option>)}
          </select></label>
          <label>{t('report.start')}<input className={cls.input} type="date" name="start"
            value={selection.start} disabled={selection.type === 'catalog'} /></label>
          <label>{t('report.end')}<input className={cls.input} type="date" name="end"
            value={selection.end} disabled={selection.type === 'catalog'} /></label>
        </div>
        {activity && <div className="admin-report-fields" id="report-activity-filters">
          <label>{t('admin.activity.topic')}<select className={cls.input} name="topic" value={selection.topic}>
            <option value="">{t('admin.activity.all')}</option>
            {SWBOT.activity.TOPICS.map((topic) => <option key={topic} value={topic}>{t(`feedback.topic.${topic}`)}</option>)}
          </select></label>
          <label>{t('admin.activity.mode')}<select className={cls.input} name="mode" value={selection.mode}>
            <option value="">{t('admin.activity.all')}</option>
            {SWBOT.activity.MODES.map((mode) => <option key={mode} value={mode}>{t(mode === 'ai' ? 'admin.activity.liveReplies' : `admin.mode.${mode}`)}</option>)}
          </select></label>
          {['usage', 'feedback'].includes(selection.type) && <label>{t('admin.activity.kind')}
            <select className={cls.input} name="kind" value={selection.kind}>
              <option value="">{t('admin.activity.all')}</option>
              <option value="answer">{t('admin.answerComment')}</option><option value="topic">{t('admin.topicComment')}</option>
            </select>
          </label>}
        </div>}
        <p id="report-date-scope" className={cls.muted}>{t(`report.dateScope.${activity ? 'activity' : selection.type}`)}</p>
        <p id="report-message" className={cls.muted} role="status">{message}</p>
        <div className="admin-report-actions">
          <button type="submit" className={cls.btn}>{t('report.download')}</button>
          {activity && <button type="button" id="report-copy-filters" className={cls.btnGhost} onClick={() => {
            setSelection((current) => ({ ...current, ...getAnalyticsFilters(), type: current.type }));
            setMessage('');
          }}>{t('report.useAnalyticsFilters')}</button>}
          {selection.type === 'usage' && <button type="button" id="print-usage-report" className={cls.btnGhost}
            onClick={() => {
              setPrinting(true);
              setTimeout(() => window.print(), 0);
            }}>{t('report.print')}</button>}
        </div>
      </form>
    </div>
    <section className="admin-print-report">
      {printing && <>
        <div className="admin-report-brand"><img src="/assets/sw-bot-logo.svg" alt="" />SW-BOT</div>
        <h1 className={cls.h1}>{t('report.usage')}</h1>
        <p className={cls.muted}>{t('admin.activity.scope')}</p>
        <dl className="admin-report-facts">{[
          [t('report.generatedAt'), date(new Date())],
          [t('report.start'), selection.start ? date(selection.start) : t('report.anyDate')],
          [t('report.end'), selection.end ? date(selection.end) : t('report.anyDate')],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <table><tbody>{printRows.slice(1).map(([label, value]) => <tr key={label}><th>{label}</th><td>{value ?? t('report.unknown')}</td></tr>)}</tbody></table>
      </>}
    </section>
  </div>;
}
