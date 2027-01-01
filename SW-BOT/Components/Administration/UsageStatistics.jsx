import { useRef, useState } from 'react';
import { classes, useAppState } from '../shared.js';
import {
  activityStats, departmentLabel, getAnalyticsFilters, modeLabel, setAnalyticsFilters, topicLabel,
} from '../services/adminService.js';
import { buildAnalyticsCharts } from '../services/analyticsService.js';
import AnalyticsChart from './AnalyticsChart.jsx';

export default function UsageStatistics() {
  useAppState();
  const [filters, setFilters] = useState(() => getAnalyticsFilters());
  const [draft, setDraft] = useState(() => getAnalyticsFilters());
  const [preset, setPreset] = useState('');
  const startDate = useRef(null);
  const { t, number } = SWBOT.i18n;
  const cls = classes();
  const stats = activityStats(filters);
  if (SWBOT.user.Auth.currentUser()?.role !== 'admin') return null;
  const hasScope = Boolean(filters.start || filters.end || filters.department || filters.topic || filters.mode || filters.kind);
  const charts = buildAnalyticsCharts(stats, filters);

  return <div className="space-y-4">
    <p className={cls.muted}>{t('admin.activity.scope')}</p>
    <form id="analytics-filters" className={`${cls.card} space-y-3`} onSubmit={(event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.currentTarget));
      delete data.preset;
      setFilters(data);
      setAnalyticsFilters(data);
    }} onReset={(event) => {
      event.preventDefault();
      setFilters({});
      setDraft({});
      setPreset('');
      setAnalyticsFilters({});
    }}>
      <div className="admin-analytics-filters">
        <label className="block text-sm">{t('admin.activity.dateRange')}
          <select name="preset" className={cls.input} value={preset} onChange={(event) => {
            const value = event.target.value;
            setPreset(value);
            if (value === 'custom') {
              setDraft({ ...draft, preset: value });
              startDate.current?.focus();
              return;
            }
            if (!value) {
              setDraft({ ...draft, preset: '', start: '', end: '' });
              return;
            }
            const today = new Date();
            const end = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
            const start = end - (Number(value) - 1) * 86_400_000;
            setDraft({
              ...draft, preset: value, start: new Date(start).toISOString().slice(0, 10),
              end: new Date(end).toISOString().slice(0, 10),
            });
          }}>
            {[
              ['', 'allDates'], ['7', 'last7'], ['30', 'last30'], ['custom', 'customDates'],
            ].map(([value, key]) => <option key={value} value={value}>{t(`admin.activity.${key}`)}</option>)}
          </select>
        </label>
        {[
          ['start', 'admin.activity.from', filters.start || ''],
          ['end', 'admin.activity.to', filters.end || ''],
        ].map(([name, label, value]) => <label key={name} className="block text-sm">{t(label)}
          <input ref={name === 'start' ? startDate : undefined} name={name} type="date" className={cls.input}
            value={draft[name] ?? value} onChange={(event) => {
              setPreset('custom');
              setDraft({ ...draft, preset: 'custom', [name]: event.target.value });
            }} />
        </label>)}
        <label className="block text-sm">{t('admin.activity.department')}
          <select name="department" className={cls.input} value={draft.department ?? filters.department ?? ''}
            onChange={(event) => setDraft({ ...draft, department: event.target.value })}>
            <option value="">{t('admin.activity.all')}</option>
            {SWBOT.activity.DEPARTMENTS.map((value) => <option key={value} value={value}>{departmentLabel(value)}</option>)}
          </select>
        </label>
        <label className="block text-sm">{t('admin.activity.topic')}
          <select name="topic" className={cls.input} value={draft.topic ?? filters.topic ?? ''}
            onChange={(event) => setDraft({ ...draft, topic: event.target.value })}>
            <option value="">{t('admin.activity.all')}</option>
            {SWBOT.activity.TOPICS.map((value) => <option key={value} value={value}>{topicLabel(value)}</option>)}
          </select>
        </label>
        <label className="block text-sm">{t('admin.activity.mode')}
          <select name="mode" className={cls.input} value={draft.mode ?? filters.mode ?? ''}
            onChange={(event) => setDraft({ ...draft, mode: event.target.value })}>
            <option value="">{t('admin.activity.all')}</option>
            {SWBOT.activity.MODES.map((value) => <option key={value} value={value}>{modeLabel(value)}</option>)}
          </select>
        </label>
        <label className="block text-sm">{t('admin.activity.kind')}
          <select name="kind" className={cls.input} value={draft.kind ?? filters.kind ?? ''}
            onChange={(event) => setDraft({ ...draft, kind: event.target.value })}>
            <option value="">{t('admin.activity.all')}</option>
            <option value="answer">{t('admin.answerComment')}</option>
            <option value="topic">{t('admin.topicComment')}</option>
          </select>
        </label>
      </div>
      <p className={cls.muted}>{t('admin.activity.filterScope')}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={cls.btn}>{t('admin.activity.apply')}</button>
        <button type="reset" className={cls.btnGhost}>{t('admin.activity.resetFilters')}</button>
      </div>
    </form>
    <dl className="admin-metrics">{[
      ...(!filters.topic && !filters.mode ? [[t('admin.activity.conversations'), stats.conversations]] : []),
      [t('admin.activity.questions'), stats.chatMessages],
      [t('admin.ratingsCount'), stats.ratingsCount],
      [t('admin.averageRating'), stats.averageRating === null ? t('admin.noRatings') : t('admin.ratingValue', {
        rating: number(stats.averageRating, { maximumFractionDigits: 2 }),
      })],
      ...(!hasScope ? [
        [t('admin.coursesSelected'), stats.coursesSelected],
        [t('admin.gradesEntered'), stats.gradesEntered],
        [t('admin.announcementsCount'), stats.announcements],
      ] : []),
    ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{typeof value === 'number' ? number(value) : value}</dd></div>)}</dl>
    {(filters.topic || filters.mode) && <p className={cls.muted}>{t('admin.activity.segmentedScope')}</p>}
    <div id="analytics-charts" className="analytics-grid">
      {charts.map((chart) => <AnalyticsChart key={chart.id} chart={chart} />)}
    </div>
  </div>;
}
