import { useEffect, useRef, useState } from 'react';
import { classes, useAppState } from '../shared.js';
import ChatHistory from './ChatHistory.jsx';

export default function Chat() {
  const state = useAppState();
  const [input, setInput] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [connection, setConnection] = useState('checking');
  const [diagnostics, setDiagnostics] = useState(null);
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [teachingTerm, setTeachingTerm] = useState('');
  const [semester, setSemester] = useState('');
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [rating, setRating] = useState('');
  const [comment, setComment] = useState('');
  const transcript = useRef(null);
  useEffect(() => {
    const admin = SWBOT.user.Auth.currentUser()?.role === 'admin';
    SWBOT.api.aiStatus({ details: admin }).then((result) => {
      const next = admin ? result.state : result;
      setConnection(next);
      if (admin) setDiagnostics(result);
      SWBOT.chat.Chat.configure({ status: next });
    });
  }, [state.user?.role]);

  useEffect(() => {
    SWBOT.chat.Chat.configure({ scope: {
      department: department || undefined,
      academicYear: academicYear || undefined,
      semester: semester ? Number(semester) : undefined,
      teachingTerm,
    } });
  }, [state.user?.role, department, academicYear, semester, teachingTerm]);

  useEffect(() => {
    const latest = transcript.current?.lastElementChild;
    if (latest) latest.scrollIntoView({ block: 'nearest' });
  }, [state.chat.length, state.chat.at(-1)?.pending]);

  useEffect(() => {
    if (!SWBOT.cache.activeFeedbackTopic()) {
      setFeedbackOpen(false);
      setRating('');
      setComment('');
    }
  }, [state.chat.length, state.topicFeedback.through]);

  const { t, number } = SWBOT.i18n;
  const cls = classes();
  const pending = state.chat.some((message) => message.pending);
  const admin = SWBOT.user.Auth.currentUser()?.role === 'admin';
  const canUseAi = ['untested', 'connected', 'unavailable'].includes(connection);
  const programs = SWBOT.api.academicPrograms().filter(program => program.department === department);
  const years = [...new Set(programs.map(program => program.academicYear))];
  const selectedYear = academicYear || (years.length === 1 ? years[0] : '');
  const matching = programs.filter(program => program.academicYear === selectedYear);
  const programLimit = matching.length === 1 ? matching[0].semesters : null;
  const semesters = SWBOT.user.Auth.studyOptions(department).semesters.filter((value) => !programLimit || value <= programLimit);
  const topic = SWBOT.cache.activeFeedbackTopic();

  return <>
    <h1 className={`${cls.h1} chat-page-title`}>{t('chat.title')}</h1>
    <div className="chat-layout">
      <section className="chat-thread" aria-labelledby="chat-history-title">
        <header className="chat-thread-heading"><h2 id="chat-history-title">{t('chat.history')}</h2></header>
        <div id="chat-log" ref={transcript} className={`chat-transcript${state.chat.length ? '' : ' chat-transcript--empty'}`}
          role="log" aria-labelledby="chat-history-title" tabIndex="0">
          {state.chat.length ? <ChatHistory messages={state.chat} onCourseDetails={(code) => {
            SWBOT.courses.pendingDetails = code;
            location.hash = '#/courses';
          }} /> : <p className="chat-welcome">{t('chat.welcome')}</p>}
        </div>
        <div className="chat-composer">
          <div className="chat-topic-feedback">
            {topic && (!feedbackOpen
              ? <button type="button" className={cls.btnGhost} onClick={() => setFeedbackOpen(true)}>{t('feedback.finishTopic')}</button>
              : <form className="chat-topic-form" aria-describedby="topic-feedback-optional" onSubmit={(event) => {
                event.preventDefault();
                if (SWBOT.cache.closeFeedbackTopic(topic, Number(rating), comment)) {
                  SWBOT.ui.toastMessage('feedback.thanks');
                  setFeedbackOpen(false);
                  setRating('');
                  setComment('');
                }
              }}>
                <p id="topic-feedback-optional">{t('feedback.optional')}</p>
                <div className="chat-topic-fields">
                  <label htmlFor="topic-feedback-rating">{t('feedback.rating')}
                    <select id="topic-feedback-rating" className={cls.input} required value={rating}
                      onChange={(event) => setRating(event.target.value)}>
                      <option value="">{t('feedback.choose')}</option>
                      {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{number(value)}</option>)}
                    </select>
                  </label>
                  <label htmlFor="topic-feedback-comment">{t('feedback.commentOptional')}
                    <textarea id="topic-feedback-comment" className={cls.input} rows="2" maxLength="500" dir="auto"
                      placeholder={t('feedback.commentHint')} value={comment} onChange={(event) => setComment(event.target.value)} />
                  </label>
                </div>
                <div className="chat-feedback-actions"><button className={cls.btn} type="submit">{t('feedback.submit')}</button>
                  <button className={cls.btnGhost} type="button" onClick={() => {
                    if (SWBOT.cache.closeFeedbackTopic(topic)) {
                      SWBOT.ui.toastMessage('feedback.closed');
                      setFeedbackOpen(false);
                      setRating('');
                      setComment('');
                    }
                  }}>{t('feedback.skip')}</button></div>
              </form>)}
          </div>
          <form className="chat-composer-form" onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const message = input;
            setInput('');
            SWBOT.chat.Chat.send(message);
          }}>
            <input id="chat-input" maxLength="600" className={cls.input} placeholder={t('chat.placeholder')}
              aria-label={t('chat.input')} dir="auto" value={input} onChange={(event) => setInput(event.target.value)} />
            <button className={cls.btn} type="submit" disabled={pending}>{t('chat.send')}</button>
          </form>
        </div>
      </section>
      <aside className="chat-options" aria-labelledby="chat-options-title">
        <h2 id="chat-options-title">{t('chat.responseOptions')}</h2>
        <label>{t('recommend.teachingTerm')}
          <select className={cls.input} value={teachingTerm} disabled={pending}
            onChange={event => setTeachingTerm(event.target.value)}>
            <option value="">—</option>
            {['א', 'ב', 'קיץ'].map(term => <option key={term} value={term}>{term}</option>)}
          </select>
        </label>
        <label className="chat-ai-option"><input id="chat-ai" type="checkbox" checked={enabled} disabled={pending || !canUseAi}
          aria-describedby="chat-ai-privacy chat-ai-status" onChange={(event) => {
            const value = event.target.checked;
            setEnabled(value);
            SWBOT.chat.Chat.configure({ enabled: value });
          }} /><span>{t('chat.aiOptIn')}</span></label>
        <p id="chat-ai-status" className="chat-response-status" role="status" data-state={connection}>
          {t(`chat.aiStatus.${connection}`)}
        </p>
        <p id="chat-ai-privacy">{t('chat.aiPrivacy')}</p>
        {admin && <>
          <fieldset className="chat-admin-scope" disabled={pending}>
            <legend>{t('chat.scope.title')}</legend>
            <label htmlFor="chat-scope-department">{t('auth.department')}</label>
            <select id="chat-scope-department" className={cls.input} value={department}
              onChange={(event) => {
                setDepartment(event.target.value);
                setAcademicYear('');
                setSemester('');
              }}>
              <option value="">{t('chat.scope.selectDepartment')}</option>
              {SWBOT.user.Auth.departments.map((value) => <option key={value} value={value}>{t(`department.${value}`)}</option>)}
            </select>
            {years.length > 1 && <label>{t('courses.curriculumYear')}
              <select className={cls.input} value={academicYear} onChange={event => {
                setAcademicYear(event.target.value);
                setSemester('');
              }}>
                <option value="">—</option>
                {years.map(year => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>}
            <label htmlFor="chat-scope-semester">{t('academic.semesterLabel')}</label>
            <select id="chat-scope-semester" className={cls.input} value={semester} disabled={!department}
              onChange={(event) => setSemester(event.target.value)}>
              <option value="">{t('chat.scope.selectSemester')}</option>
              {semesters.map((value) => <option key={value} value={value}>{number(value)}</option>)}
            </select>
          </fieldset>
          <details id="chat-ai-diagnostics" className="chat-ai-diagnostics">
            <summary>{t('chat.diagnostics.title')}</summary>
            <dl id="chat-ai-diagnostic-values">
              {[
                ['provider', diagnostics?.provider === 'gemini' ? 'Gemini' : t('chat.diagnostics.none')],
                ['model', diagnostics?.model || t('chat.diagnostics.none')],
                ['status', t(`chat.aiStatus.${connection}`)],
                ['lastSuccess', diagnostics?.lastSuccess ? new Intl.DateTimeFormat(SWBOT.i18n.lang(), {
                  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jerusalem',
                }).format(new Date(diagnostics.lastSuccess)) : t('chat.diagnostics.none')],
                ['error', diagnostics?.lastError ? [
                  diagnostics.lastError.code,
                  Number.isInteger(diagnostics.lastError.httpStatus) ? `HTTP ${diagnostics.lastError.httpStatus}` : '',
                  Number.isInteger(diagnostics.lastError.proxyStatus) ? `Proxy HTTP ${diagnostics.lastError.proxyStatus}` : '',
                ].filter(Boolean).join(' · ') : t('chat.diagnostics.none')],
                ['fallback', t(!enabled || diagnostics?.fallback !== false ? 'chat.diagnostics.active' : 'chat.diagnostics.ready')],
              ].map(([key, value]) => <div key={key}><dt>{t(`chat.diagnostics.${key}`)}</dt>
                <dd data-ai-diagnostic={key}><bdi>{value}</bdi></dd></div>)}
            </dl>
          </details>
        </>}
      </aside>
    </div>
  </>;
}
