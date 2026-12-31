import UsabilityCalculator from './UsabilityCalculator.jsx';
import { useState } from 'react';
import { classes, useAppState } from '../shared.js';

export default function FeedbackManagement() {
  const state = useAppState();
  const [filters, setFilters] = useState({});
  const { t, date, number } = SWBOT.i18n;
  const cls = classes();
  const admin = SWBOT.user.Auth.currentUser()?.role === 'admin';
  if (!admin) return null;
  const records = SWBOT.cache.feedbackRecords(filters);

  return <div className="space-y-4">
    <p className={cls.muted}>{t('admin.activity.scope')}</p>
    <UsabilityCalculator />
    <form key={JSON.stringify(filters)} id="feedback-filters" className={`${cls.card} space-y-3`} onSubmit={(event) => {
      event.preventDefault();
      const next = Object.fromEntries(new FormData(event.currentTarget));
      const end = event.currentTarget.elements.end;
      end.setCustomValidity(next.start && next.end && next.start > next.end ? t('admin.activity.invalidDates') : '');
      if (event.currentTarget.reportValidity()) setFilters(next);
    }} onReset={(event) => {
      event.preventDefault();
      setFilters({});
      event.currentTarget.elements.end.setCustomValidity('');
    }}>
      <div className="grid gap-3 md:grid-cols-3">
        <label>{t('admin.activity.from')}<input name="start" type="date" className={cls.input} defaultValue={filters.start || ''} /></label>
        <label>{t('admin.activity.to')}<input name="end" type="date" className={cls.input} defaultValue={filters.end || ''} /></label>
        {[
          ['kind', [['answer', t('admin.answerComment')], ['topic', t('admin.topicComment')]]],
          ['rating', [1, 2, 3, 4, 5].map((value) => [String(value), number(value)])],
          ['reaction', [['up', t('chat.helpful')], ['down', t('chat.notHelpful')]]],
          ['topic', SWBOT.activity.TOPICS.map((value) => [value, t(`feedback.topic.${value}`)])],
          ['mode', [...SWBOT.activity.MODES, 'unknown'].map((value) => [value,
            t(value === 'ai' ? 'admin.activity.liveReplies' : value === 'unknown' ? 'admin.activity.modeUnknown' : `admin.mode.${value}`)])],
          ['department', SWBOT.activity.DEPARTMENTS.map((value) => [value,
            t(value === 'unknown' ? 'admin.activity.departmentUnknown' : `department.${value}`)])],
        ].map(([name, options]) => <label key={name}>{t(`admin.activity.${name}`)}
          <select name={name} className={cls.input} defaultValue={filters[name] || ''}>
            <option value="">{t('admin.activity.all')}</option>
            {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>)}
      </div>
      <div className="flex flex-wrap gap-2"><button type="submit" className={cls.btn}>{t('admin.activity.apply')}</button>
        <button type="reset" className={cls.btnGhost}>{t('admin.activity.resetFilters')}</button></div>
    </form>
    {!records.length ? <p role="status" className={cls.muted}>{t('admin.activity.emptyFeedback')}</p> : <>
      <p role="status" className={cls.muted}>{t('admin.activity.resultCount', { count: number(records.length) })}</p>
      <ul className="mt-3 space-y-3">{records.map((record, index) => <li key={`${record.createdAt}-${index}`}
        className={`${cls.card}${record.reaction === 'down' || record.rating !== null && record.rating <= 2 ? ' admin-feedback-attention' : ''}`}>
        <h3 className="font-semibold">{t(`feedback.topic.${record.topic}`)}</h3>
        <dl className="my-2 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
          {[
            [t('admin.activity.kind'), t(record.kind === 'topic' ? 'admin.topicComment' : 'admin.answerComment')],
            [t('admin.activity.department'), t(record.department === 'unknown' ? 'admin.activity.departmentUnknown' : `department.${record.department}`)],
            [t('admin.activity.date'), date(record.createdAt)],
            [t(record.kind === 'answer' ? 'admin.activity.reaction' : 'admin.activity.rating'),
              record.kind === 'answer' ? t(record.reaction === 'up' ? 'chat.helpful' : 'chat.notHelpful')
                : t('admin.ratingValue', { rating: number(record.rating) })],
            [t('admin.activity.mode'), (record.responseModes.length ? record.responseModes : ['unknown']).map((mode) =>
              t(mode === 'ai' ? 'admin.activity.liveReplies' : mode === 'unknown' ? 'admin.activity.modeUnknown' : `admin.mode.${mode}`)).join(' · ')],
          ].map(([label, value]) => <div key={label}><dt className={cls.muted}>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        {record.comment && <p className="admin-comment"><span className={cls.muted}>{t('admin.activity.comments')}</span>
          <span className="block whitespace-pre-wrap" dir="auto">{record.comment}</span></p>}
      </li>)}</ul>
    </>}
  </div>;
}
