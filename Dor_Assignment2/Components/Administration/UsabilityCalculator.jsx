import { useState } from 'react';
import { classes } from '../shared.js';
import { susScore } from '../services/usability.mjs';

export default function UsabilityCalculator() {
  const [answers, setAnswers] = useState(() => Array(10).fill(0));
  const { t, number } = SWBOT.i18n;
  const cls = classes();
  const score = susScore(answers);
  return <details className={cls.card}>
    <summary className="cursor-pointer font-medium">{t('sus.title')}</summary>
    <p className={cls.muted}>{t('sus.instructions')}</p>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {answers.map((answer, index) => <label key={index}>
        {t('sus.item', { index: number(index + 1) })}
        <select className={cls.input} value={answer} onChange={event => {
          const next = Number(event.target.value);
          setAnswers(previous => previous.map((value, i) => i === index ? next : value));
        }}>
          <option value="0">—</option>
          {[1, 2, 3, 4, 5].map(value => <option value={value} key={value}>{number(value)}</option>)}
        </select>
      </label>)}
    </div>
    <p role="status">{score === null
      ? t('sus.missing', { count: number(answers.filter(value => !value).length) })
      : t('sus.score', { score: number(score, { maximumFractionDigits: 1 }) })}</p>
    <button type="button" className={cls.btnGhost} onClick={() => setAnswers(Array(10).fill(0))}>{t('sus.clear')}</button>
  </details>;
}
