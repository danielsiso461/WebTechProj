import { classes, useAppState } from '../shared.js';
import { displayAnnouncement } from '../services/announcementService.js';

export default function AnnouncementItem({ item, editable = false, onEdit, onToggle, onDelete }) {
  const state = useAppState();
  const { t, date } = SWBOT.i18n;
  const cls = classes();
  const content = displayAnnouncement(item);
  const status = editable ? SWBOT.api.announcementStatus(item) : '';
  const department = item.department === 'all' ? t('announcement.department.all') : t(`department.${item.department}`);
  return <article className={`bulletin-entry ${editable ? 'bulletin-entry--managed' : ''}`}
    data-category={SWBOT.api.announcementCategoryId(item.category)}>
    <div className="bulletin-meta">
      <span className="bulletin-category">{content.category}</span>
      {(item.department !== 'all' || editable) && <span>{department}</span>}
      {item.publicationDate && <time dateTime={item.publicationDate}><bdi>{date(item.publicationDate)}</bdi></time>}
      {item.priority === 'high' && <strong>{t('announcement.priority.high')}</strong>}
      {editable && <span className="admin-management-status" data-published={status === 'active'}>
        {t(`announcement.status.${status}`)}</span>}
      {editable && item.expirationDate && <span>{t('announcement.expires', { date: date(item.expirationDate) })}</span>}
    </div>
    <div className="bulletin-content">
      <h2 lang={content.language}><bdi>{content.title}</bdi></h2>
      <p className="bulletin-body" dir="auto" lang={content.language}>{content.body}</p>
      {content.source && <span className={cls.muted}>{content.source}</span>}
      {editable && <div className="bulletin-item-actions">
        <button type="button" className={cls.btnGhost} aria-label={t('announcement.editNamed', { title: content.title })}
          onClick={() => onEdit(item.id)}>{t('announcement.edit')}</button>
        <button type="button" className={cls.btnGhost}
          aria-label={t(`${item.status === 'published' ? 'announcement.unpublish' : 'announcement.publish'}Named`, { title: content.title })}
          onClick={() => onToggle(item)}>{t(item.status === 'published' ? 'announcement.unpublish' : 'announcement.publish')}</button>
        <button type="button" className={`${cls.btnGhost} bulletin-delete`}
          aria-label={t('announcement.deleteNamed', { title: content.title })} onClick={() => onDelete(item, content.title)}>
          {t('announcement.delete')}</button>
      </div>}
    </div>
  </article>;
}
