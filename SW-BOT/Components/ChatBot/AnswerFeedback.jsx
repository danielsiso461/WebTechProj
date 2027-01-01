import { useState } from 'react';
import { classes, useAppState } from '../shared.js';

export default function AnswerFeedback({ index, message }) {
  const state = useAppState();
  const [comment, setComment] = useState('');
  const { t } = SWBOT.i18n;
  const cls = classes();
  const reaction = SWBOT.cache.answerReaction(message);
  if (message.pending) return null;
  if (reaction) {
    const savedComment = SWBOT.cache.answerFeedbackComment(message);
    return <div className="chat-answer-feedback">
      <p role="status">{t('chat.feedbackThanks')}</p>
      {savedComment && <p className="chat-feedback-comment" dir="auto">{savedComment}</p>}
    </div>;
  }
  return <div className="chat-answer-feedback chat-answer-tools">
    <details><summary>{t('feedback.commentOptional')}</summary>
      <textarea id={`answer-comment-${index}`} className={cls.input} rows="2" maxLength="500" dir="auto"
        aria-label={t('feedback.commentOptional')} placeholder={t('feedback.commentHint')}
        value={comment} onChange={(event) => setComment(event.target.value)} />
    </details>
    <div className="chat-feedback-actions">
      <button type="button" className={cls.btnGhost} aria-label={t('chat.helpful')}
        onClick={() => SWBOT.cache.recordAnswerFeedback(index, 'up', comment)}>{t('chat.helpful')}</button>
      <button type="button" className={cls.btnGhost} aria-label={t('chat.notHelpful')}
        onClick={() => SWBOT.cache.recordAnswerFeedback(index, 'down', comment)}>{t('chat.notHelpful')}</button>
    </div>
  </div>;
}
