const DAY = 86_400_000;
const COLORS = ['#1d54ab', '#087b74', '#7053a1', '#a45613', '#ab3851'];

function activityLabel(key) {
  return SWBOT.i18n.t(`admin.activity.${key}`);
}

function grouped(id, titleKey, type, rows, entries, description = '', detail = []) {
  return {
    id,
    title: SWBOT.i18n.t(titleKey),
    type,
    labels: rows.map(([label]) => label),
    description,
    detail,
    series: entries.map(([label, color], index) => ({
      label: SWBOT.i18n.t(label),
      color: color || COLORS[index % COLORS.length],
      values: rows.map((row) => row[index + 1]),
    })),
  };
}

function trend(stats, filters, includeConversations) {
  const days = Object.keys(stats.questionsByDate).sort();
  const weekly = (Date.parse(filters.end || days.at(-1)) - Date.parse(filters.start || days[0])) / DAY > 31;
  const group = (instant) => weekly ? instant - ((new Date(instant).getUTCDay() + 6) % 7) * DAY : instant;
  const counts = new Map();
  for (const day of days) {
    const instant = Date.parse(day);
    if (!Number.isFinite(instant)) continue;
    const key = group(instant);
    const row = counts.get(key) || [0, 0];
    row[0] += stats.questionsByDate[day];
    row[1] += stats.conversationsByDate[day] || 0;
    counts.set(key, row);
  }
  const observed = [...counts.keys()].sort((a, b) => a - b);
  if (observed.length) {
    const first = filters.start ? group(Date.parse(filters.start)) : observed[0];
    const last = filters.end ? group(Date.parse(filters.end)) : observed.at(-1);
    const step = DAY * (weekly ? 7 : 1);
    if (Number.isFinite(first) && Number.isFinite(last) && (last - first) / step <= 104) {
      for (let instant = first; instant <= last; instant += step) {
        if (!counts.has(instant)) counts.set(instant, [0, 0]);
      }
    }
  }
  const rows = [...counts].sort(([a], [b]) => a - b);
  const format = new Intl.DateTimeFormat(SWBOT.i18n.lang?.() || 'en', {
    month: 'short', day: 'numeric', timeZone: 'UTC', calendar: 'gregory',
  });
  return {
    id: 'questions',
    title: activityLabel('activityOverTime'),
    type: 'line',
    description: activityLabel(weekly ? 'weekly' : 'daily'),
    labels: rows.map(([instant]) => SWBOT.i18n.date(new Date(instant).toISOString().slice(0, 10))),
    axisLabels: rows.map(([instant]) => format.format(instant)),
    positions: rows.length > 1 ? rows.map(([instant]) => (instant - rows[0][0]) / (rows.at(-1)[0] - rows[0][0])) : undefined,
    series: [
      { label: activityLabel('questions'), color: COLORS[0], values: rows.map(([, values]) => values[0]) },
      ...(includeConversations
        ? [{ label: activityLabel('conversations'), color: COLORS[1], values: rows.map(([, values]) => values[1]) }]
        : []),
    ],
  };
}

function coverage(department) {
  const programs = SWBOT.api.catalogCoverage().filter((program) => !department || department === program.department);
  const rows = programs.map((program) => [
    SWBOT.i18n.t(`department.${program.department}`), program.verified, program.cached, program.unverified,
  ]);
  const detail = programs.map((program) => [
    ['admin.activity.courseTotal', program.count],
    ['admin.activity.unconfirmedAvailability', program.unverifiedAvailability],
  ].map(([key, count]) => SWBOT.i18n.t(key, { count: SWBOT.i18n.number(count) })).join(' · '));
  return grouped('coverage', 'admin.activity.coverage', 'stacked', rows, [
    ['admin.activity.statusVerified', COLORS[0]],
    ['admin.activity.statusCached', COLORS[1]],
    ['admin.activity.statusPartial', COLORS[3]],
  ], activityLabel('coverageNote'), detail);
}

function issueChart(stats) {
  const rows = Object.entries(stats.issues).map(([topic, { unanswered, negative, low }]) => [
    SWBOT.i18n.t(topic === 'unknown' ? 'admin.activity.unattributed' : `feedback.topic.${topic}`),
    unanswered, negative, low,
  ]);
  rows.sort((first, second) =>
    second.slice(1).reduce((sum, value) => sum + value, 0) -
    first.slice(1).reduce((sum, value) => sum + value, 0));
  return grouped('issues', 'admin.activity.problemTopics', 'horizontal', rows, [
    ['admin.unanswered', COLORS[0]],
    ['admin.unhelpful', COLORS[4]],
    ['admin.activity.lowRatings', COLORS[3]],
  ], activityLabel('problemNote'));
}

export function buildAnalyticsCharts(stats, filters = {}) {
  const fullActivity = !filters.topic && !filters.mode;
  const average = stats.averageRating === null ? SWBOT.i18n.t('admin.noRatings')
    : SWBOT.i18n.t('admin.ratingValue', {
      rating: SWBOT.i18n.number(stats.averageRating, { maximumFractionDigits: 2 }),
    });
  const totalReactions = stats.helpful + stats.unhelpful;
  const positiveShare = totalReactions
    ? SWBOT.i18n.t('admin.activity.positiveShare', {
      share: SWBOT.i18n.number(stats.helpful / totalReactions, { style: 'percent' }),
    })
    : '';
  const ratingRows = stats.ratingDistribution.map((count, index) => [
    SWBOT.i18n.t('admin.ratingBucket', { rating: SWBOT.i18n.number(index + 1) }), count,
  ]);
  const topicRows = Object.entries(stats.topics).sort((first, second) => second[1] - first[1])
    .map(([topic, count]) => [
      SWBOT.i18n.t(topic === 'unknown' ? 'admin.activity.unattributed' : `feedback.topic.${topic}`), count,
    ]);
  const departmentRows = SWBOT.activity.DEPARTMENTS
    .filter((key) => (!filters.department || filters.department === key) &&
      (key !== 'unknown' || stats.questionsByDepartment[key]))
    .map((key) => [
      SWBOT.i18n.t(key === 'unknown' ? 'admin.activity.departmentUnknown' : `department.${key}`),
      stats.questionsByDepartment[key] || 0,
      stats.conversationsByDepartment[key] || 0,
    ]);
  const modeRows = [
    ...Object.entries(stats.modes).map(([mode, count]) => [
      SWBOT.i18n.t(mode === 'ai' ? 'admin.activity.liveReplies' : mode === 'unknown'
        ? 'admin.activity.modeUnknown' : `admin.mode.${mode}`), count,
    ]),
    [SWBOT.i18n.t('admin.aiFallbacks'), stats.aiFallbacks],
    [SWBOT.i18n.t('admin.unanswered'), stats.unanswered],
  ];
  const charts = [
    trend(stats, filters, fullActivity),
    grouped('topics', 'admin.topics', 'horizontal', topicRows, [['admin.activity.questions']]),
    grouped('ratings', 'admin.ratingDistribution', 'vertical', ratingRows, [['admin.ratingsCount']],
      `${average} · ${SWBOT.i18n.t('admin.activity.resultCount', { count: SWBOT.i18n.number(stats.ratingsCount) })}`),
    grouped('reactions', 'admin.activity.reactions', 'vertical', [[
      activityLabel('answerReactions'), stats.helpful, stats.unhelpful,
    ]], [['admin.helpful', COLORS[1]], ['admin.unhelpful', COLORS[4]]], positiveShare),
    grouped('modes', 'admin.responseModes', 'horizontal', modeRows, [['admin.activity.replyEvents']],
      activityLabel('modeNote')),
    grouped('departments', 'admin.activity.questionsByDepartment', 'horizontal', departmentRows, [
      ['admin.activity.questions'],
      ...(fullActivity ? [['admin.activity.conversations']] : []),
    ]),
    coverage(filters.department),
    issueChart(stats),
  ];
  return charts;
}

export function chartGeometry({ type, labels, axisLabels = labels, positions, series }, rtl) {
  const stacked = type === 'stacked';
  const horizontal = type === 'horizontal' || stacked;
  const line = type === 'line';
  const width = 460;
  const height = horizontal ? 48 + labels.length * 32 : 221;
  const left = horizontal ? (rtl ? 25 : 157) : 44;
  const right = horizontal && rtl ? width - 157 : width - 25;
  const top = 19;
  const bottom = height - 35;
  const maxima = stacked
    ? labels.map((_, index) => series.reduce((total, entry) => total + entry.values[index], 0))
    : series.flatMap(({ values }) => values);
  const maximum = Math.max(1, ...maxima);
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, maximum / 4)));
  const tickStep = Math.ceil(maximum / (4 * magnitude)) * magnitude;
  const tickLimit = Math.ceil(maximum / tickStep) * tickStep;
  const ticks = Array.from({ length: Math.ceil(tickLimit / tickStep) + 1 }, (_, index) => index * tickStep);
  const across = (ratio) => rtl ? right - ratio * (right - left) : left + ratio * (right - left);
  const up = (value) => bottom - value / tickLimit * (bottom - top);
  const band = labels.length ? (right - left) / labels.length : 0;
  const x = (index) => across(line && positions ? positions[index] : (index + .5) / Math.max(1, labels.length));
  const anchor = (value) => rtl ? ({ start: 'end', end: 'start' }[value] || value) : value;
  const axes = [];
  const step = Math.ceil(labels.length / 5);

  for (const value of ticks) {
    if (horizontal) {
      const position = across(value / tickLimit);
      axes.push({ kind: 'path', d: `M${position} ${top}V${bottom + 13}` });
      axes.push({ kind: 'label', x: position, y: height - 6, text: SWBOT.i18n.number(value), anchor: 'middle' });
    } else {
      const position = up(value);
      axes.push({ kind: 'path', d: `M${left} ${position}H${right}` });
      axes.push({
        kind: 'label', x: rtl ? right + 5 : left - 5, y: position + 4,
        text: SWBOT.i18n.number(value), anchor: rtl ? 'start' : 'end',
      });
    }
  }
  axisLabels.forEach((label, index) => {
    if (horizontal) {
      const alignment = rtl ? 'start' : 'end';
      axes.push({
        kind: 'label', x: rtl ? right + 8 : left - 8, y: top + index * 32 + 13,
        text: Array.from(label).length > 21 ? `${Array.from(label).slice(0, 20).join('')}…` : label,
        anchor: anchor(alignment),
      });
    } else if (index % step === 0 || index === labels.length - 1 && index % step >= step / 2) {
      axes.push({
        kind: 'label', x: x(index), y: bottom + 23,
        text: Array.from(label).length > 21 ? `${Array.from(label).slice(0, 20).join('')}…` : label,
        anchor: 'middle',
      });
    }
  });

  const marks = [];
  series.forEach((entry, group) => {
    const color = entry.color || COLORS[group % COLORS.length];
    if (line) {
      marks.push({
        kind: 'line', color, dashed: Boolean(group),
        points: entry.values.map((value, index) => `${x(index)},${up(value)}`).join(' '),
      });
    }
    entry.values.forEach((value, index) => {
      const title = `${labels[index]} · ${entry.label} · ${SWBOT.i18n.number(value)}`;
      if (line) {
        marks.push({ kind: 'circle', color, title, cx: x(index), cy: up(value), radius: group ? 3 : 5 });
      } else if (horizontal) {
        const length = value / tickLimit * (right - left);
        const thickness = stacked ? 18 : Math.min(19, 23 / series.length);
        const preceding = stacked
          ? series.slice(0, group).reduce((total, prior) => total + prior.values[index], 0) : 0;
        const start = across(preceding / tickLimit);
        marks.push({
          kind: 'rect', color, title, x: rtl ? start - length : start,
          y: top + index * 32 + (stacked ? 0 : group * thickness),
          width: length, height: thickness - 1, radius: stacked ? 0 : 2,
        });
      } else {
        const bar = Math.min(40, band * .68 / series.length);
        const position = x(index) + (group - series.length / 2) * bar;
        marks.push({
          kind: 'rect', color, title, x: position, y: up(value),
          width: bar - 2, height: bottom - up(value), radius: 3,
        });
      }
    });
  });
  return { width, height, axes, marks };
}

export async function downloadAnalyticsChart(svg, chart, rtl) {
  if (!svg) throw new Error('Chart SVG is unavailable');
  const source = new XMLSerializer().serializeToString(svg);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  const canvas = document.createElement('canvas');
  const pad = 30;
  const { width, height } = svg.viewBox.baseVal;
  const legend = chart.series.map((entry, index) => [
    entry.label, entry.color || COLORS[index % COLORS.length],
  ]);
  canvas.width = width * 2 + pad * 2;
  canvas.height = height * 2 + legend.length * 25 + 95;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Chart canvas is unavailable');
  await image.decode();
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = rtl ? 'right' : 'left';
  context.direction = rtl ? 'rtl' : 'ltr';
  context.fillStyle = '#183451';
  context.font = 'bold 26px system-ui';
  const edge = rtl ? canvas.width - pad : pad;
  context.fillText(chart.title, edge, 36, canvas.width - pad * 2);
  context.font = '18px system-ui';
  legend.forEach(([label, color], index) => {
    const y = 58 + index * 25;
    context.fillStyle = color;
    context.fillRect(rtl ? edge - 14 : edge, y, 14, 14);
    context.fillStyle = '#183451';
    context.fillText(label, edge + (rtl ? -23 : 23), y + 13, canvas.width - pad * 2 - 23);
  });
  context.drawImage(image, pad, 70 + legend.length * 25, width * 2, height * 2);
  const blob = await new Promise((resolve, reject) => canvas.toBlob((result) => {
    if (result) resolve(result);
    else reject(new Error('Chart PNG encoding failed'));
  }));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sw-bot-${chart.id}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
