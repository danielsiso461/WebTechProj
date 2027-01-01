const DEPARTMENTS = ['softwareEngineering', 'computerScience', 'informationSystems'];
const ACTIVITY_REPORTS = ['usage', 'feedback', 'ratings', 'topics', 'departments'];
let analyticsFilters = {};
SWBOT.bus.on('auth:changed', () => {
  analyticsFilters = {};
});
export const REPORT_TYPES = [...ACTIVITY_REPORTS, 'announcements', 'faq', 'catalog'];
export const REPORT_FILENAMES = {
  usage: 'usage-report.csv',
  feedback: 'feedback-records.csv',
  ratings: 'topic-ratings.csv',
  topics: 'academic-topics.csv',
  departments: 'department-activity.csv',
  announcements: 'announcement-records.csv',
  faq: 'faq-records.csv',
  catalog: 'academic-catalog-summary.csv',
};

export function activityStats(filters = {}) {
  return {
    ...SWBOT.cache.usageStats(filters),
    announcements: SWBOT.api.managedAnnouncements().length,
  };
}

export function getAnalyticsFilters() {
  return { ...analyticsFilters };
}

export function setAnalyticsFilters(filters) {
  analyticsFilters = { ...filters };
}

export function verificationStatus(record) {
  return ['verified-official', 'cached-official', 'supplemental', 'demonstration', 'unverified']
    .includes(record.verificationStatus) ? record.verificationStatus : 'unverified';
}

export function departmentLabel(value) {
  if (DEPARTMENTS.includes(value)) return SWBOT.i18n.t(`department.${value}`);
  if (value === 'all') return SWBOT.i18n.t('report.allAudience');
  if (value === 'unknown') return SWBOT.i18n.t('report.unknownDepartment');
  return SWBOT.i18n.t('report.allDepartments');
}

export function topicLabel(value) {
  return SWBOT.i18n.t(value === 'unknown' ? 'admin.activity.unattributed' : `feedback.topic.${value}`);
}

export function modeLabel(value) {
  return SWBOT.i18n.t(value === 'ai' ? 'admin.activity.liveReplies' : value === 'unknown'
    ? 'admin.activity.modeUnknown' : `admin.mode.${value}`);
}

function inPeriod(value, { start, end }) {
  const day = typeof value === 'string' ? value.slice(0, 10) : '';
  return (!start || day >= start) && (!end || day <= end);
}

function feedbackRows(filters, ratingsOnly) {
  const records = SWBOT.cache.feedbackRecords(ratingsOnly ? { ...filters, kind: 'topic' } : filters);
  return [
    ['report.date', 'auth.department', 'report.feedbackKind', 'report.topic', 'report.reaction', 'report.rating', 'admin.responseModes', 'report.comment']
      .map((key) => SWBOT.i18n.t(key)),
    ...records.map((record) => [
      record.createdAt, departmentLabel(record.department || 'unknown'),
      SWBOT.i18n.t(record.kind === 'topic' ? 'admin.topicComment' : 'admin.answerComment'),
      SWBOT.i18n.t(`feedback.topic.${record.topic}`),
      record.reaction ? SWBOT.i18n.t(record.reaction === 'up' ? 'chat.helpful' : 'chat.notHelpful') : '',
      record.rating, record.responseModes.map((mode) => SWBOT.i18n.t(mode === 'ai' ? 'admin.activity.liveReplies' : `admin.mode.${mode}`)).join(' / '),
      record.comment,
    ]),
  ];
}

export function reportRows(type, filters = {}) {
  if (SWBOT.user.Auth.currentUser()?.role !== 'admin') return [];
  const stats = activityStats(filters);
  if (type === 'usage') {
    const hasScope = Boolean(filters.start || filters.end || filters.department || filters.topic || filters.mode || filters.kind);
    return [
      [SWBOT.i18n.t('admin.metric'), SWBOT.i18n.t('admin.value')],
      ...(!filters.topic && !filters.mode ? [[SWBOT.i18n.t('admin.activity.conversations'), stats.conversations]] : []),
      ...[
        [SWBOT.i18n.t('admin.activity.questions'), stats.chatMessages],
        [SWBOT.i18n.t('admin.helpful'), stats.helpful],
        [SWBOT.i18n.t('admin.unhelpful'), stats.unhelpful],
        [SWBOT.i18n.t('admin.unanswered'), stats.unanswered],
        [SWBOT.i18n.t('admin.ratingsCount'), stats.ratingsCount],
        [SWBOT.i18n.t('admin.averageRating'), stats.averageRating ?? SWBOT.i18n.t('admin.noRatings')],
      ],
      ...(!hasScope ? [
        [SWBOT.i18n.t('admin.coursesSelected'), stats.coursesSelected],
        [SWBOT.i18n.t('admin.gradesEntered'), stats.gradesEntered],
        [SWBOT.i18n.t('admin.announcementsCount'), stats.announcements],
      ] : []),
      ...stats.ratingDistribution.map((count, index) => [
        SWBOT.i18n.t('admin.ratingBucket', { rating: SWBOT.i18n.number(index + 1) }), count,
      ]),
      ...Object.entries(stats.topics).sort((first, second) => second[1] - first[1])
        .map(([topic, count]) => [
          SWBOT.i18n.t(topic === 'unknown' ? 'admin.activity.unattributed' : `feedback.topic.${topic}`), count,
        ]),
      ...Object.entries(stats.modes).map(([mode, count]) => [
        SWBOT.i18n.t(mode === 'ai' ? 'admin.activity.liveReplies' : mode === 'unknown'
          ? 'admin.activity.modeUnknown' : `admin.mode.${mode}`), count,
      ]),
      [SWBOT.i18n.t('admin.aiFallbacks'), stats.aiFallbacks],
    ];
  }
  if (type === 'feedback' || type === 'ratings') return feedbackRows(filters, type === 'ratings');
  if (type === 'topics') return [
    [SWBOT.i18n.t('report.topic'), SWBOT.i18n.t('report.replyCount')],
    ...Object.entries(stats.topics).sort((a, b) => b[1] - a[1])
      .map(([topic, count]) => [SWBOT.i18n.t(`feedback.topic.${topic}`), count]),
  ];
  if (type === 'departments') return [
    [SWBOT.i18n.t('auth.department'), SWBOT.i18n.t('admin.activity.questions'), SWBOT.i18n.t('admin.activity.conversations')],
    ...Object.entries(stats.questionsByDepartment).map(([key, count]) => [
      departmentLabel(key), count, stats.conversationsByDepartment[key] || 0,
    ]),
  ];
  if (type === 'announcements') {
    const records = SWBOT.api.managedAnnouncements().filter((record) =>
      (!filters.department || record.department === filters.department) && inPeriod(record.publicationDate, filters));
    return [
      ['report.record', 'report.titleField', 'report.body', 'announcement.category', 'auth.department',
        'report.publicationDate', 'report.expirationDate', 'report.priority', 'report.status', 'report.origin']
        .map((key) => SWBOT.i18n.t(key)),
      ...records.map((record) => {
        const translation = record.translations[SWBOT.i18n.lang()] || record.original || Object.values(record.translations)[0] || {};
        return [
          record.id, translation.title || '', translation.body || '', SWBOT.i18n.t(`announcement.category.${record.category}`),
          departmentLabel(record.department), record.publicationDate, record.expirationDate,
          SWBOT.i18n.t(`announcement.priority.${record.priority}`),
          SWBOT.i18n.t(`announcement.status.${SWBOT.api.announcementStatus(record)}`),
          SWBOT.i18n.t(record.sample ? 'report.sample' : 'report.authored'),
        ];
      }),
    ];
  }
  if (type === 'faq') {
    const records = SWBOT.api.managedFAQs().filter((record) =>
      (!filters.department || record.department === filters.department) && inPeriod(record.updatedAt || record.createdAt, filters));
    return [
      ['report.record', 'announcement.category', 'auth.department', 'report.status', 'report.updatedAt', 'report.origin',
        ...['he', 'ar', 'en'].flatMap((language) => [
          SWBOT.i18n.t('report.languageField', { field: SWBOT.i18n.t('report.question'), language: SWBOT.i18n.t(`report.language.${language}`) }),
          SWBOT.i18n.t('report.languageField', { field: SWBOT.i18n.t('report.answer'), language: SWBOT.i18n.t(`report.language.${language}`) }),
        ])],
      ...records.map((record) => [
        record.id, SWBOT.i18n.t(`resources.category.${record.category}`), departmentLabel(record.department),
        SWBOT.i18n.t(record.published ? 'report.published' : 'report.draft'), record.updatedAt || record.createdAt,
        SWBOT.i18n.t(record.sample ? 'report.sample' : 'report.authored'),
        ...['he', 'ar', 'en'].flatMap((language) => [record.question[language], record.answer[language]]),
      ]),
    ];
  }
  if (type === 'catalog') {
    return [
      ['auth.department', 'courses.curriculumYear', 'report.courseCount', 'report.verifiedCount', 'report.cachedCount',
        'report.unverifiedCount', 'report.missingCreditsCount', 'report.unverifiedAvailability', 'report.retrievedAt', 'report.source']
        .map((key) => SWBOT.i18n.t(key)),
      ...SWBOT.api.catalogCoverage().filter((program) => !filters.department || program.department === filters.department)
        .map((program) => [
          departmentLabel(program.department), program.academicYear, program.count, program.verified, program.cached,
          program.unverified, program.missingCredits, program.unverifiedAvailability, program.retrievedAt, program.sourceUrl,
        ]),
    ];
  }
  return [];
}

export function toCsv(rows) {
  const cell = (value) => {
    let text = String(value ?? '');
    const formulaPrefix = /^[\s\p{Cf}\p{Cc}]*[=+@\-＝＋＠－]/u;
    const controlPrefix = /^[\s\p{Cf}]*[\t\r\n]/u;
    if (typeof value === 'string' && (formulaPrefix.test(text) || controlPrefix.test(text))) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

export function downloadCsv(filename, rows) {
  if (SWBOT.user.Auth.currentUser()?.role !== 'admin') return;
  const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
