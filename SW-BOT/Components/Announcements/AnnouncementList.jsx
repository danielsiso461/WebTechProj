import { useState } from 'react';
import { classes, useAppState } from '../shared.js';
import AnnouncementEditor from './AnnouncementEditor.jsx';
import AnnouncementItem from './AnnouncementItem.jsx';

export default function AnnouncementList({ editable = false }) {
  const state = useAppState();
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const { t, searchText } = SWBOT.i18n;
  const cls = classes();
  const records = editable ? SWBOT.api.managedAnnouncements().sort((a, b) =>
    (b.publicationDate || '').localeCompare(a.publicationDate || '') ||
    (b.createdAt || '').localeCompare(a.createdAt || '')) : SWBOT.api.visibleAnnouncements();
  const shown = editable ? records.filter((record) => {
    const state = SWBOT.api.announcementStatus(record);
    const text = [
      ...Object.values(record.translations || {}).flatMap((entry) => [entry?.title, entry?.body]),
      record.original?.title, record.original?.body,
    ].join(' ');
    return (!department || record.department === department) &&
      (!status || record.status === status || state === status) &&
      (!from || (record.publicationDate && record.publicationDate >= from)) &&
      (!through || (record.publicationDate && record.publicationDate <= through)) &&
      (!query || searchText(text).includes(searchText(query)));
  }) : records;

  return <div className="information-page">
    {!editable
      ? <header className="information-heading"><h1 className={cls.h1}>{t('announcements')}</h1></header>
      : <div className="bulletin-layout bulletin-layout--editor">
        <section>
          <h2 className={cls.h2}>{t('announcement.records')}</h2>
          <div className={`bulletin-filters ${cls.card}`}>
            <label htmlFor="announcement-search">{t('announcement.search')}</label>
            <input id="announcement-search" type="search" dir="auto" value={query} className={cls.input}
              onChange={(event) => setQuery(event.target.value)} />
            <div className="bulletin-filter-grid">
              <label>{t('announcement.field.department')}<select className={cls.input} value={department}
                onChange={(event) => setDepartment(event.target.value)}>
                <option value="">{t('announcement.anyDepartment')}</option><option value="all">{t('announcement.department.all')}</option>
                {SWBOT.user.Auth.departments.map((d) => <option key={d} value={d}>{t(`department.${d}`)}</option>)}
              </select></label>
              <label>{t('announcement.field.status')}<select className={cls.input} value={status}
                onChange={(event) => setStatus(event.target.value)}>
                <option value="">{t('announcement.anyStatus')}</option>
                {['draft', 'published', 'scheduled', 'active', 'expired'].map((value) =>
                  <option key={value} value={value}>{t(`announcement.status.${value}`)}</option>)}
              </select></label>
              <label>{t('announcement.from')}<input type="date" dir="ltr" value={from} className={cls.input}
                onChange={(event) => setFrom(event.target.value)} /></label>
              <label>{t('announcement.through')}<input type="date" dir="ltr" value={through} className={cls.input}
                onChange={(event) => setThrough(event.target.value)} /></label>
            </div>
          </div>
        </section>
        <section id="ann-editor">{editing && <AnnouncementEditor
          item={records.find((item) => item.id === editing) || null} onCancel={() => setEditing(false)} />}
          {!editing && <button type="button" className={cls.btn} onClick={() => setEditing(true)}>{t('announcement.createTitle')}</button>}
        </section>
      </div>}
    <div className="bulletin-list">
      {editable && from && through && from > through
        ? <p className="bulletin-error" role="status">{t('announcement.invalidDateRange')}</p>
        : shown.length ? shown.map((item) => <AnnouncementItem key={item.id} item={item} editable={editable}
          onEdit={setEditing} onToggle={async (record) => {
            const publish = record.status === 'draft';
            const result = await SWBOT.api.setAnnouncementPublished(record.id, publish);
            SWBOT.ui.toastMessage(result.error || (publish ? 'announcement.published' : 'announcement.unpublished'));
          }} onDelete={async (record, title) => {
            if (!window.confirm(t('announcement.confirmDelete', { title }))) return;
            const result = await SWBOT.api.removeAnnouncement(record.id);
            SWBOT.ui.toastMessage(result.error || 'announcement.deleted');
          }} />)
          : <p className={cls.muted}>{t(editable && records.length ? 'announcement.noMatches' : 'announcement.empty')}</p>}
    </div>
  </div>;
}
