import TimetableRules from '../Courses/TimetableRules.jsx';
import { classes, useAppState } from '../shared.js';
import AnswerFeedback from './AnswerFeedback.jsx';

export default function ChatHistory({ messages, onCourseDetails }) {
  const state = useAppState();
  const { t, courseName, number } = SWBOT.i18n;
  const cls = classes();
  const sourceAllowlist = /^(?:https:\/\/(?:w3\.braude\.ac\.il|braude\.ac\.il|info\.braude\.ac\.il)\/)/;

  return <>{messages.map((message, index) => {
    const text = SWBOT.chat.messageText(message);
    if (message.role === 'user') return <div key={`user-${index}`} className="chat-turn chat-turn--user">
      <p className="chat-turn-label">{t('chat.you')}</p>
      <p className="chat-message-body" dir="auto">{text}</p>
    </div>;
    const reply = message.reply || {};
    const localMode = reply.mode === 'local' ? 'chat.localMode' : 'chat.ruleMode';
    const status = message.pending ? 'chat.aiPending' : message.aiUnavailable ? 'chat.aiUnavailable' : '';
    return <div key={`bot-${index}`} className="chat-turn chat-turn--assistant">
      {!(message.ai && reply.key === 'chat.answer.help') && <>
        <p className="chat-turn-label">{t(localMode)}</p>
        {text.split(/\r?\n(?:[ \t]*\r?\n)+/).map((part, paragraphIndex) =>
          <p key={paragraphIndex} className="chat-message-body" dir="auto">{part}</p>)}
      </>}
      {reply.timedScope && <p>{t('recommend.timedScope', reply.timedScope)}</p>}
      {reply.retakes?.length > 0 && <p>{t('recommend.retake')} · <bdi>{reply.retakes.join(', ')}</bdi></p>}
      {reply.deferred?.length > 0 && <p>{t('recommend.defer')} · <bdi>{reply.deferred.join(', ')}</bdi></p>}
      {(reply.recommendations?.length > 0 || ['recommend.noCatalog', 'recommend.noMatches', 'recommend.noWithinWorkload',
        'recommend.unverifiedSchedule', 'recommend.unknownScheduledCredits', 'chat.answer.help', 'chat.answer.error'].includes(reply.key)) &&
        <p className="chat-message-note">{t('recommend.confirm')} <a href="https://w3.braude.ac.il/department/software/staff/"
          target="_blank" rel="noopener noreferrer"><bdi>04-9901827 · maayany@braude.ac.il</bdi></a></p>}
      {reply.sample && <p className="chat-message-note">{t('chat.sampleAnswer')}</p>}
      {reply.faqAnswer && <p className="chat-message-note">{t('resources.adminAnswer')}</p>}
      {reply.recommendations?.length > 0 && <div className="chat-recommendations">
        {reply.recommendationNotes?.map((note, noteIndex) => <p key={noteIndex} className="chat-message-note">
          {t(note.key, note.params?.credits === undefined ? note.params : {
            ...note.params, credits: number(note.params.credits),
          })}
        </p>)}
        {reply.recommendations.map((item) => {
          const course = SWBOT.api.course(item.code);
          if (!course) return null;
          const pickedGrades = Object.hasOwn(state.gradeCourses, item.code);
          const pickedSchedule = Object.hasOwn(state.scheduleCourses, item.code);
          const facts = [
            ['credits', item.credits === null ? t('recommend.unknown') : number(item.credits)],
            ['semester', item.semester === null ? t('recommend.unknown') : number(item.semester)],
            ['type', t(item.elective === null ? 'recommend.unknown' : item.elective
              ? 'recommend.type.elective' : 'recommend.type.required')],
            ['prerequisites', item.prerequisites === null ? t('recommend.unknown')
              : item.prerequisites?.length ? item.prerequisites.join(', ') : t('recommend.noRequirements')],
            ['corequisites', item.corequisites === null ? t('recommend.unknown')
              : item.corequisites?.length ? item.corequisites.join(', ') : t('recommend.noRequirements')],
            ...(item.unmet?.length ? [['unmet', item.unmet.join(', ')]] : []),
          ];
          return <article key={item.code} className="chat-recommendation">
            <header className="chat-recommendation-heading"><h3><bdi>{courseName(course)}</bdi></h3>
              <bdi className="chat-course-code">{item.code}</bdi></header>
            <dl className="chat-recommendation-facts">
              {facts.map(([key, value]) => <div key={key}><dt>{t(`recommend.${key}`)}</dt><dd><bdi>{value}</bdi></dd></div>)}
            </dl>
            <div className="chat-recommendation-notes">
              <TimetableRules evidence={item.timetable} />
              {item.originalRequirements && <p><strong>{t('recommend.originalRequirements')}</strong> · <bdi>{item.originalRequirements}</bdi></p>}
              <p><strong>{t('recommend.reason')}</strong> · {t(`recommend.reason.${item.reason}`)}</p>
              <p><strong>{t('recommend.eligibility')}</strong> · {t(`recommend.eligibility.${item.eligibility}`)}</p>
              <p>{t('recommend.availability.unverified')}</p>
              {item.workloadUnknown && <p>{t('recommend.workloadUnknown')}</p>}
              {item.gradeOnly && <p>{t('recommend.gradeOnly')}</p>}
              {item.planned && <p>{t('recommend.planned')}</p>}
            </div>
            {item.sourceUrl && <a className="chat-source-link" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
              {t(item.verificationStatus === 'cached-official' ? 'recommend.source' : 'recommend.sourceCurrent')}
            </a>}
            <div className="chat-recommendation-actions">
              <button type="button" className={cls.btnGhost} onClick={() => onCourseDetails(item.code)}>{t('recommend.details')}</button>
              <button type="button" className={cls.btnGhost} aria-pressed={pickedGrades}
                onClick={() => SWBOT.grades.rules.setPick(item.code, !pickedGrades, item)}>
                {t(pickedGrades ? 'courses.removeFromGrades' : 'courses.addToGrades')}</button>
              <button type="button" className={cls.btnGhost} aria-pressed={pickedSchedule}
                onClick={() => SWBOT.schedule.rules.setPick(item.code, !pickedSchedule, item)}>
                {t(pickedSchedule ? 'courses.removeFromSchedule' : 'courses.addToSchedule')}</button>
            </div>
          </article>;
        })}
      </div>}
      {message.ai && <div className="chat-ai-answer">
        <p className="chat-turn-label">{t(message.ai.provider === 'gemini' ? 'chat.aiMode' : 'chat.aiAdapterMode')}</p>
        {message.ai.answer.split(/\r?\n(?:[ \t]*\r?\n)+/).map((part, paragraphIndex) =>
          <p key={paragraphIndex} className="chat-message-body" dir="auto">{part}</p>)}
        <p className="chat-citations">{t('chat.aiSources')} {message.ai.sources.filter((source) => sourceAllowlist.test(source.sourceUrl))
          .map((source) => <a key={source.code} href={source.sourceUrl} target="_blank" rel="noopener noreferrer">
            <bdi>{source.code}</bdi></a>)}</p>
      </div>}
      {message.aiInterpreted && <p className="chat-message-note">{t('chat.aiInterpreted')}</p>}
      {status && <p className="chat-response-status" role="status">{t(status)}</p>}
      <AnswerFeedback index={index} message={message} />
    </div>;
  })}</>;
}
