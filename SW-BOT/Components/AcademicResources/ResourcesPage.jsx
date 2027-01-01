import { useState } from 'react';
import { classes, useAppState } from '../shared.js';
import FAQList from './FAQList.jsx';
import FormsList from './FormsList.jsx';

export default function ResourcesPage({ management = '' }) {
  const state = useAppState();
  const [editingId, setEditingId] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [department, setDepartment] = useState('');
  const [error, setError] = useState('');
  const { t, searchText } = SWBOT.i18n;
  const cls = classes();
  const admin = management === 'faq' || management === 'forms';
  const kind = management;
  const faq = kind === 'faq';
  const fields = faq ? ['question', 'answer'] : ['title', 'description'];
  const records = faq ? SWBOT.api.managedFAQs() : SWBOT.api.managedForms();
  const record = records.find(({ id }) => id === editingId);
  const save = faq ? SWBOT.api.saveFAQ : SWBOT.api.saveForm;
  const remove = faq ? SWBOT.api.deleteFAQ : SWBOT.api.deleteForm;
  const publish = faq ? SWBOT.api.publishFAQ : SWBOT.api.publishForm;
  const labels = faq ? ['question', 'answer'] : ['formTitle', 'description'];
  const filtered = records.filter((item) => {
    const text = fields.flatMap((field) => Object.values(item[field] || {})).join(' ');
    return (!category || category === item.category) &&
      (!status || status === String(item.published)) &&
      (!department || department === (item.department || '')) &&
      (!query || searchText(text).includes(searchText(query)));
  });

  if (admin && SWBOT.user.Auth.currentUser()?.role !== 'admin') {
    return <p role="alert">{t('resources.permissionDenied')}</p>;
  }
  if (!admin) {
    return <div className="information-page">
      <header className="information-heading"><h1 className={cls.h1}>{t('resources.title')}</h1>
        <p className={cls.muted}>{t('resources.provenance')}</p></header>
      <div className="resource-layout"><FAQList /><FormsList /></div>
    </div>;
  }

  return <div className="information-page">
    <div className="bulletin-layout bulletin-layout--editor">
      <section className={cls.card}>
        <h2 className={cls.h2}>{t(`resources.${record ? (faq ? 'editFAQ' : 'editForm') : (faq ? 'addFAQ' : 'addForm')}`)}</h2>
        <form key={editingId || 'new'} className="space-y-4" noValidate onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const input = {
            id: record?.id || null, category: data.get('category'),
            department: data.get('department') || null, published: data.get('published') === 'true',
          };
          fields.forEach((field) => {
            input[field] = { he: data.get(`${field}He`), ar: data.get(`${field}Ar`) };
          });
          if (!faq) input.url = data.get('url');
          const result = await save(input);
          setError(result.error || '');
          if (!result.error) {
            setEditingId('');
            SWBOT.ui.toastMessage('resources.saved');
          }
        }}>
          <div className="grid gap-4 lg:grid-cols-2">{['he', 'ar'].map((language) =>
            <div key={language} className="space-y-3">{fields.map((field, index) => <label key={field} className="block text-sm font-medium">
              {t(`resources.${labels[index]}`)} · {t(`resources.${language}`)}
              {index === 0
                ? <input name={`${field}${language === 'he' ? 'He' : 'Ar'}`} lang={language} dir="rtl" required maxLength="250"
                  defaultValue={record?.[field]?.[language] || ''} className={cls.input} />
                : <textarea name={`${field}${language === 'he' ? 'He' : 'Ar'}`} lang={language} dir="rtl" required
                  maxLength={faq ? 4000 : 2000} rows="3" defaultValue={record?.[field]?.[language] || ''} className={cls.input} />}
            </label>)}</div>)}</div>
          {!faq && <label className="block text-sm font-medium">{t('resources.formUrl')}
            <input name="url" type="url" maxLength="2048" dir="ltr" defaultValue={record?.url || ''} className={cls.input} />
          </label>}
          <div className="grid gap-3 sm:grid-cols-3">
            <label>{t('resources.category')}<select name="category" className={cls.input} defaultValue={record?.category || 'general'}>
              {SWBOT.api.resourceCategories.map((key) => <option key={key} value={key}>{t(`resources.category.${key}`)}</option>)}
            </select></label>
            <label>{t('resources.department')}<select name="department" className={cls.input} defaultValue={record?.department || ''}>
              <option value="">{t('resources.allDepartments')}</option>
              {SWBOT.user.Auth.departments.map((key) => <option key={key} value={key}>{t(`department.${key}`)}</option>)}
            </select></label>
            <label>{t('resources.status')}<select name="published" className={cls.input} defaultValue={String(record?.published || false)}>
              <option value="false">{t('resources.draft')}</option><option value="true">{t('resources.published')}</option>
            </select></label>
          </div>
          <p role="alert" data-draft-message={error || undefined} className="text-sm text-rose-700">{error ? t(error) : ''}</p>
          <div className="flex flex-wrap gap-2"><button className={cls.btn} type="submit">{t('resources.save')}</button>
            {record && <button type="button" className={cls.btnGhost} onClick={() => { setEditingId(''); setError(''); }}>
              {t('resources.cancel')}</button>}
          </div>
        </form>
      </section>
      <section className={cls.card}>
        <h2 className={cls.h2}>{t(`resources.${faq ? 'existingFAQ' : 'existingForms'}`)}</h2>
        <label className="block text-sm font-medium">{t(`resources.${faq ? 'search' : 'searchForms'}`)}
          <input type="search" dir="auto" className={cls.input} value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>{t('resources.category')}<select className={cls.input} value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">{t('resources.allCategories')}</option>
            {SWBOT.api.resourceCategories.map((key) => <option key={key} value={key}>{t(`resources.category.${key}`)}</option>)}
          </select></label>
          <label>{t('resources.department')}<select className={cls.input} value={department} onChange={(event) => setDepartment(event.target.value)}>
            <option value="">{t('admin.activity.all')}</option>
            {SWBOT.user.Auth.departments.map((key) => <option key={key} value={key}>{t(`department.${key}`)}</option>)}
          </select></label>
          <label>{t('resources.status')}<select className={cls.input} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{t('resources.allStatuses')}</option><option value="true">{t('resources.published')}</option>
            <option value="false">{t('resources.draft')}</option>
          </select></label>
        </div>
        <div>{filtered.length ? filtered.map((item) => <article key={item.id} className="border-b border-slate-200 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="break-words font-semibold" dir="auto">{SWBOT.api.resourceText(item[fields[0]])}</h3>
            <span className="admin-management-status" data-published={item.published}>{t(item.published ? 'resources.published' : 'resources.draft')}</span>
          </div>
          <p className={`${cls.muted} whitespace-pre-wrap break-words`} dir="auto">{SWBOT.api.resourceText(item[fields[1]])}</p>
          <p className={cls.muted}>{t(`resources.category.${item.category}`)} · {t(item.department ? `department.${item.department}` : 'resources.allDepartments')}</p>
          {item.url && <a className="resource-official-link" href={SWBOT.api.safeResourceUrl(item.url)} target="_blank" rel="noopener noreferrer">{t('resources.openForm')}</a>}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={cls.btnGhost} onClick={() => { setEditingId(item.id); setError(''); }}>{t('resources.edit')}</button>
            <button type="button" className={cls.btnGhost} onClick={async () => {
              const result = await publish(item.id, !item.published);
              if (result.error) SWBOT.ui.toastMessage(result.error);
            }}>
              {t(item.published ? 'resources.unpublish' : 'resources.publish')}</button>
            <button type="button" className={cls.btnGhost} onClick={async () => {
              if (window.confirm(t('resources.confirmDelete', { title: SWBOT.api.resourceText(item[fields[0]]) }))) {
                const result = await remove(item.id);
                if (result.error) SWBOT.ui.toastMessage(result.error);
              }
            }}>{t('resources.delete')}</button>
          </div>
        </article>) : <p role="status" className={cls.muted}>{t('resources.empty')}</p>}</div>
      </section>
    </div>
  </div>;
}
