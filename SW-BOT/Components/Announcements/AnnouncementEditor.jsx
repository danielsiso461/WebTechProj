import { useState } from 'react';
import { classes, useAppState } from '../shared.js';

export default function AnnouncementEditor({ item, onCancel }) {
  const state = useAppState();
  const [errors, setErrors] = useState({});
  const { t } = SWBOT.i18n;
  const cls = classes();
  const { statuses, priorities, categories, titleLimit, bodyLimit } = SWBOT.api.announcementOptions;
  const useSampleText = item?.sample && !item.original && !Object.values(item.translations).some(Boolean);

  return <form key={item?.id || 'new'} className="bulletin-editor" aria-labelledby="ann-form-title" noValidate
    onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const input = {
        translations: {
          he: { title: data.get('titleHe'), body: data.get('bodyHe') },
          ar: { title: data.get('titleAr'), body: data.get('bodyAr') },
        },
        original: item?.original ? { title: data.get('titleOriginal'), body: data.get('bodyOriginal') } : null,
        category: data.get('category'), department: data.get('department'),
        publicationDate: data.get('publicationDate'), expirationDate: data.get('expirationDate'),
        priority: data.get('priority'), status: data.get('status'),
      };
      const result = await SWBOT.api.saveAnnouncement(input, item?.id);
      setErrors(result.errors || (result.error ? { form: result.error } : {}));
      if (result.id) {
        setErrors({});
        SWBOT.ui.toastMessage(item ? 'announcement.saved' : 'announcement.created');
        onCancel();
      } else {
        const first = Object.keys(result.errors || {})[0];
        form.querySelector(`[name="${first === 'content' ? 'titleHe' : first}"]`)?.focus();
      }
    }}>
    <h2 id="ann-form-title" className={cls.h2}>{t(item ? 'announcement.editTitle' : 'announcement.createTitle')}</h2>
    {['he', 'ar'].map((language) => <fieldset key={language} className="bulletin-editor-language">
      <legend>{t(`announcement.language.${language}`)}</legend>
      <label>{t('announcement.title')}
        <input name={`title${language === 'he' ? 'He' : 'Ar'}`} lang={language} dir="auto"
        maxLength={titleLimit} defaultValue={item?.translations?.[language]?.title ||
          (useSampleText ? t(`announcement.${item.id}.title`, {}, language) : '')}
          className={cls.input} aria-invalid={Boolean(errors[language]) || undefined} />
      </label>
      <label>{t('announcement.body')}
        <textarea name={`body${language === 'he' ? 'He' : 'Ar'}`} lang={language} dir="auto" maxLength={bodyLimit} rows="3"
        defaultValue={item?.translations?.[language]?.body ||
          (useSampleText ? t(`announcement.${item.id}.body`, {}, language) : '')} className={cls.input}
          aria-invalid={Boolean(errors[language]) || undefined} />
      </label>
      {errors[language] && <p className="bulletin-error" role="alert">{t(errors[language])}</p>}
    </fieldset>)}
    {item?.original && <fieldset className="bulletin-editor-language"><legend>{t('announcement.language.original')}</legend>
      <label>{t('announcement.title')}<input name="titleOriginal" dir="auto" defaultValue={item.original.title} className={cls.input} /></label>
      <label>{t('announcement.body')}<textarea name="bodyOriginal" dir="auto" rows="3" defaultValue={item.original.body} className={cls.input} /></label>
    </fieldset>}
    {errors.content && <p className="bulletin-error" role="alert">{t(errors.content)}</p>}
    <label>{t('announcement.field.category')}<select name="category" className={cls.input} defaultValue={item?.category || 'general'}>
      {(item?.category && !categories.includes(item.category) ? [...categories, item.category] : categories)
        .map((value) => <option key={value} value={value}>
          {categories.includes(value) ? t(`announcement.category.${value}`) : value}
        </option>)}
    </select></label>
    <label>{t('announcement.field.department')}<select name="department" className={cls.input} defaultValue={item?.department || 'all'}>
      {['all', ...SWBOT.user.Auth.departments].map((value) => <option key={value} value={value}>
        {value === 'all' ? t('announcement.department.all') : t(`department.${value}`)}
      </option>)}
    </select></label>
    <label>{t('announcement.field.publicationDate')}<input type="date" name="publicationDate" dir="ltr" required
      defaultValue={item?.publicationDate || SWBOT.api.announcementToday()} className={cls.input} /></label>
    <label>{t('announcement.field.expirationDate')}<input type="date" name="expirationDate" dir="ltr"
      defaultValue={item?.expirationDate || ''} className={cls.input} /></label>
    <label>{t('announcement.field.priority')}<select name="priority" className={cls.input} defaultValue={item?.priority || 'normal'}>
      {priorities.map((value) => <option key={value} value={value}>{t(`announcement.priority.${value}`)}</option>)}
    </select></label>
    <label>{t('announcement.field.status')}<select name="status" className={cls.input} defaultValue={item?.status || 'draft'}>
      {statuses.map((value) => <option key={value} value={value}>{t(`announcement.status.${value}`)}</option>)}
    </select></label>
    {errors.form && <p className="bulletin-error" role="status">{t(errors.form)}</p>}
    <div className="bulletin-editor-actions"><button type="submit" className={cls.btn}>
      {t(item ? 'announcement.save' : 'announcement.create')}</button>
      {item && <button type="button" className={cls.btnGhost} onClick={onCancel}>{t('announcement.cancel')}</button>}
    </div>
  </form>;
}
