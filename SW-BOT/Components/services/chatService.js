SWBOT.chat = SWBOT.chat || {};

let useAi = false;
let activeMessage = null;
let connection = 'checking';
let adminScope = {};
let scopeBoundary = null;

function canUseAi() {
  return connection === 'untested' || connection === 'connected' || connection === 'unavailable';
}

function academicQuestion(text, profile) {
  let question = text.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[redacted]');
  const studentId = profile?.studentId;
  if (/^\d+$/.test(studentId || '')) {
    const digits = [...studentId].map((digit) => {
      const number = Number(digit);
      return `[${digit}${String.fromCodePoint(0x660 + number)}${String.fromCodePoint(0x6f0 + number)}]`;
    }).join('');
    question = question.replace(new RegExp(`(?<![0-9٠-٩۰-۹])${digits}(?![0-9٠-٩۰-۹])`, 'g'), '[redacted]');
  }
  for (const value of new Set([profile?.name, profile?.username])) {
    if (!value || value.length < 3) continue;
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    question = question.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu'), '[redacted]');
  }
  return question.slice(0, 480);
}

const FAQ_TOPICS = {
  faq1: /הרשמה לקורסים|(?:موعد|متى|كيف).*(?:التسجيل|اسجل).*(?:مساق|مقرر)|course registration|register for courses/,
  faq2: /כמה נקודות זכות|(?:كم|عدد).*(?:ساعة معتمدة|ساعات معتمدة|نقاط دراسية|وحدات دراسية)|(?:how many|number of).*(?:credits|credit hours)/,
  faq3: /קורס חובה.*(?:קורס )?בחירה|(?:مساق|مقرر).*(?:اجباري|الزامي|مطلوب).*(?:اختياري)|(?:required|compulsory).*elective/,
  faq4: /איך מחשבים.*ממוצע|(?:كيف|طريقة).*(?:حسب|حساب).*(?:المعدل|المتوسط)|how.*(?:calculate|compute).*(?:average|mean)/,
  faq5: /דחיית מבחן|(?:تاجيل|ارجاء).*(?:امتحان|اختبار)|defer.*exam|exam deferral/,
};
const AVERAGE_COMMANDS = [
  /^(?:מה ה?)?ממוצע/,
  /^(?:ما (?:هو )?|احسب )?(?:معدلي|المعدل|متوسطي)(?:\s|[؟?]|$)/,
  /^(?:(?:what(?: is|s)?|show) (?:my |the )?)?(?:weighted )?average(?:\s|[?]|$)/,
];

function findCourse(text) {
  const query = SWBOT.i18n.searchText(text);
  if (!query) return null;
  const codeMatch = SWBOT.api.course(query);
  if (codeMatch) return codeMatch;
  const matches = SWBOT.api.courses().map((course) => ({
    course,
    names: ['he', 'ar', 'en'].map((language) => SWBOT.i18n.searchText(SWBOT.i18n.courseName(course, language))),
  }));
  return matches.find(({ names }) => names.includes(query))?.course
    || matches.find(({ names }) => names.some((name) => name.includes(query)))?.course || null;
}

function answerFor(text, history, scope) {
  const query = SWBOT.i18n.searchText(text);
  const [verb, noun, ...words] = text.split(/\s+/);
  const command = SWBOT.i18n.searchText([verb, noun].join(' '));
  const add = /^(?:הוסף קורס|(?:اضف|اضافة) (?:ال)?(?:مساق|مقرر|دورة)ا?|add course)$/.test(command);
  const remove = /^(?:הסר קורס|(?:احذف|ازل|ازالة|حذف) (?:ال)?(?:مساق|مقرر|دورة)ا?|remove course)$/.test(command);
  if ((add || remove) && words.length) {
    const courseQuery = words.join(' ');
    const course = findCourse(courseQuery);
    if (!course) return { key: 'chat.answer.courseNotFound', params: { query: courseQuery } };
    SWBOT.schedule.rules.setPick(course.code, add);
    return { key: add ? 'chat.answer.courseAdded' : 'chat.answer.courseRemoved', courseCode: course.code };
  }
  if (AVERAGE_COMMANDS.some((pattern) => pattern.test(query))) {
    const { average } = SWBOT.grades.rules.summary();
    return average === null ? { key: 'chat.answer.noGrades' } : { key: 'chat.answer.average', average };
  }

  const questions = SWBOT.api.faq();
  const normalizeQuestion = (value) => SWBOT.i18n.searchText(value).replace(/[?؟]+$/, '').trim();
  const normalized = normalizeQuestion(query);
  const managed = questions.find((item) => item.sample === false &&
    Object.values(item.question).some((value) => normalizeQuestion(value) === normalized));
  if (managed) return { faqAnswer: managed.answer, topic: managed.category, mode: 'local' };

  const recommendation = SWBOT.courses.Recommendations.answer(text, history, { scope });
  if (recommendation) return recommendation;
  const faq = questions.find((item) => item.sample !== false && (
    FAQ_TOPICS[item.id]?.test(query) ||
    (item.question
      ? Object.values(item.question).some((value) => normalizeQuestion(value) === normalized)
      : ['he', 'ar', 'en'].some((language) =>
        normalizeQuestion(SWBOT.i18n.t(`resources.${item.id}.question`, {}, language)) === normalized)) ||
    query.includes(SWBOT.i18n.searchText(item.q.slice(0, 6)))
  ));
  if (faq) return { key: `resources.${faq.id}.answer`, sample: true };
  return { key: 'chat.answer.help' };
}

function messageText(message) {
  const reply = message.role === 'bot' ? message.reply : null;
  if (!reply) return message.text ?? '';
  if (reply.faqAnswer) return SWBOT.api.resourceText(reply.faqAnswer);
  const { key, params = {}, courseCode, average } = reply;
  const values = { ...params };
  if (/^\d{4}-\d{4}$/.test(values.year)) values.year = `\u2066${values.year}\u2069`;
  if (courseCode) {
    const course = SWBOT.api.course(courseCode);
    values.course = course ? SWBOT.i18n.courseName(course) : courseCode;
  }
  if (average !== undefined) values.average = SWBOT.i18n.number(average);
  const text = SWBOT.i18n.t(key, values);
  if (!reply.workload) return text;
  const summary = SWBOT.i18n.t(reply.workload.key, reply.workload.params);
  return summary + '\n\n' + text;
}

function setScope(scope) {
  const next = { ...scope };
  if (next.teachingTerm !== adminScope.teachingTerm || next.department !== adminScope.department || next.academicYear !== adminScope.academicYear || next.semester !== adminScope.semester) {
    const chat = SWBOT.cache.get().chat;
    scopeBoundary = { chat, offset: chat.length };
  }
  adminScope = next;
}

SWBOT.bus.on('auth:changed', () => {
  useAi = false;
  if (activeMessage) {
    activeMessage.pending = false;
    SWBOT.cache.recordChatOutcome(activeMessage);
  }
  activeMessage = null;
  adminScope = {};
  scopeBoundary = null;
});

SWBOT.chat.Chat = {
  configure({ enabled, status, scope } = {}) {
    if (status) connection = status;
    if (typeof enabled === 'boolean') useAi = enabled && canUseAi();
    if (scope) setScope(scope);
  },
  async send(text) {
    const trimmed = text.trim();
    const state = SWBOT.cache.get();
    const chat = state.chat;
    if (!trimmed || trimmed.length > 600 || chat.some((message) => message.pending)) return;
    const profile = SWBOT.user.Auth.currentUser();
    const scope = profile?.role === 'admin' ? { ...adminScope } : { teachingTerm: adminScope.teachingTerm ?? '' };
    const scopeStart = scopeBoundary?.chat === chat ? scopeBoundary.offset : 0;
    const history = chat.slice(Math.max(scopeStart, state.topicFeedback?.through ?? 0));
    const recommendations = SWBOT.courses.Recommendations;
    let reply;
    try {
      reply = answerFor(trimmed, history, scope);
    } catch {
      reply = { key: 'chat.answer.error' };
    }
    const department = scope?.department ?? profile?.department;
    const academicYear = department && useAi && canUseAi() && recommendations.yearForScope(scope);
    const askAi = academicYear && (reply.key === 'chat.answer.help' || Boolean(reply.conversation));
    const message = { role: 'bot', reply, feedback: null, mode: reply.mode || 'rule' };
    const context = askAi ? recommendations.conversationContext(history, { scope }) : null;
    if (askAi) {
      message.pending = true;
      activeMessage = message;
    }
    SWBOT.cache.update((current) => {
      current.chat.push({ role: 'user', text: trimmed });
      current.chat.push(message);
      SWBOT.cache.recordChatQuestion(message);
    });
    if (!askAi) return;

    const isCurrent = () => activeMessage === message && SWBOT.cache.get().chat === chat && chat.includes(message);
    const language = SWBOT.i18n.lang();
    let inferred;
    let interpreted;
    let explanation;
    let explanationRequested = false;
    try {
      inferred = await SWBOT.api.aiInterpretation({
        language, department, academicYear, question: academicQuestion(trimmed, profile),
        context: context?.intent ? context : undefined,
      });
      if (!isCurrent()) return;
      if (inferred?.interpretation && !reply.recommendations?.length) {
        interpreted = recommendations.answerInterpreted(inferred.interpretation, history, { text: trimmed, scope });
        if (interpreted?.recommendations?.length || (interpreted && reply.key === 'chat.answer.help')) reply = interpreted;
      }
      const courseCodes = reply.recommendations?.slice(0, 6).map(({ code }) => code);
      if (inferred && courseCodes?.length && reply.intent) {
        explanationRequested = true;
        explanation = await SWBOT.api.aiExplanation({ language, department, academicYear, intent: reply.intent, courseCodes });
      }
    } catch {
      inferred = null;
    }
    if (!isCurrent()) return;

    activeMessage = null;
    SWBOT.cache.update(() => {
      message.pending = false;
      message.reply = reply;
      message.mode = reply.mode || 'rule';
      if (interpreted && interpreted === reply && inferred?.provider === 'gemini') message.aiInterpreted = true;
      if (explanation) {
        message.ai = explanation;
        message.mode = 'ai';
      } else if (!inferred || explanationRequested) {
        message.aiUnavailable = true;
      }
      SWBOT.cache.recordChatOutcome(message);
    });
  },
};
SWBOT.chat.messageText = messageText;
