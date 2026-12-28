import { classes, useAppState } from '../shared.js';

export default function FormsList() {
  const state = useAppState();
  const { t } = SWBOT.i18n;
  const cls = classes();
  const forms = SWBOT.api.forms();
  return <section className="resource-section" aria-labelledby="forms-title">
    <h2 id="forms-title" className={cls.h2}>{t('resources.forms')}</h2>
    {!forms.length && <p className={`resource-empty ${cls.muted}`} role="status">{t('resources.empty')}</p>}
    <ul className="resource-form-list" role="list">{forms.map((form) => <li key={form.id} className="resource-form-row">
      <span className="resource-document" aria-hidden="true" />
      <div><h3 dir="auto">{form.title}</h3><p className={`${cls.muted} whitespace-pre-wrap`} dir="auto">{form.desc}</p>
        <p className="text-xs text-slate-500">{t(form.sample ? 'resources.sampleEntry' : 'resources.adminEntry')}</p>
        {form.url && <a className="resource-official-link" href={form.url} target="_blank" rel="noopener noreferrer">{t('resources.openForm')}</a>}
      </div>
    </li>)}</ul>
    <a className="resource-official-link" href="https://w3.braude.ac.il/forms/" target="_blank" rel="noopener noreferrer">
      {t('resources.officialForms')} <span className="resource-external-mark" aria-hidden="true" />
    </a>
  </section>;
}
