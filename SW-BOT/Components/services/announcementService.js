export function displayAnnouncement(announcement) {
  const { original, translations, sample } = announcement;
  const category = SWBOT.api.announcementCategoryId(announcement.category);
  const current = SWBOT.i18n.lang();
  const hasText = original || Object.values(translations).some(Boolean);
  let language = current;
  let text = translations[current];
  const sources = sample ? [SWBOT.i18n.t('announcement.demo')] : [];
  if (sample && !hasText) {
    text = {
      title: SWBOT.i18n.t(`announcement.${announcement.id}.title`),
      body: SWBOT.i18n.t(`announcement.${announcement.id}.body`),
    };
  } else if (!text) {
    language = ['he', 'ar', 'en'].find((candidate) => translations[candidate]);
    text = original || translations[language];
    if (original) language = undefined;
    sources.push(SWBOT.i18n.t('announcement.original'));
  }
  return {
    category: SWBOT.api.announcementOptions.categories.includes(category)
      ? SWBOT.i18n.t(`announcement.category.${category}`) : category,
    title: text?.title ?? '',
    body: text?.body ?? '',
    source: sources.join(' · '),
    language,
  };
}
