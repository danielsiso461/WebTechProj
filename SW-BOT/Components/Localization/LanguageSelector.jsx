import { useAppState } from '../shared.js';

export default function LanguageSelector() {
  const state = useAppState();
  const { t } = SWBOT.i18n;

  return <select id="language-select" className="language-select" value={state.lang}
    aria-label={t('app.language')} onChange={(event) => SWBOT.i18n.setLang(event.target.value)}>
    <option value="he" lang="he">עברית</option>
    <option value="ar" lang="ar">العربية</option>
    <option value="en" lang="en">English</option>
  </select>;
}
