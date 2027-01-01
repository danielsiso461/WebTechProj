import { useAppState } from '../shared.js';

export default function FAQItem({ item }) {
  const state = useAppState();
  const { t } = SWBOT.i18n;
  return <details className="faq-row">
    <summary><bdi>{item.q}</bdi><span className="faq-mark" aria-hidden="true" /></summary>
    <p className="whitespace-pre-wrap" dir="auto">{item.a}</p>
    <p className="text-xs text-slate-500">{t(item.sample ? 'resources.sampleEntry' : 'resources.adminEntry')}</p>
  </details>;
}
