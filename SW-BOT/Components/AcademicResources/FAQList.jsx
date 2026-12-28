import { useState } from 'react';
import { classes, useAppState } from '../shared.js';
import FAQItem from './FAQItem.jsx';

export default function FAQList() {
  const state = useAppState();
  const [query, setQuery] = useState('');
  const { t, searchText } = SWBOT.i18n;
  const cls = classes();
  const terms = searchText(query).split(' ').filter(Boolean);
  const items = SWBOT.api.faq().filter((item) => !terms.length || ['he', 'ar', 'en'].some((language) => {
    const content = searchText(SWBOT.api.resourceText(item.question, language) + ' ' +
      SWBOT.api.resourceText(item.answer, language));
    return terms.every((term) => content.includes(term));
  }));

  return <section className="resource-section" aria-labelledby="faq-title">
    <h2 id="faq-title" className={cls.h2}>{t('resources.faq')}</h2>
    <label className="resource-search" htmlFor="faq-search"><span>{t('resources.search')}</span>
      <input id="faq-search" name="faq-search" type="search" value={query} className={cls.input}
        onChange={(event) => setQuery(event.target.value)} />
    </label>
    <div id="faq-items">{items.length
      ? items.map((item) => <FAQItem key={item.id} item={item} />)
      : <p className={`resource-empty ${cls.muted}`} role="status">{t('resources.empty')}</p>}
    </div>
  </section>;
}
