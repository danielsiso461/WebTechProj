import { days, terms } from '../services/courseEdit.mjs';
import { label } from './courseLabels.js';
import { classes } from '../shared.js';

const empty = { term: 'א', day: 'יום ראשון', start: '', end: '' };

export default function CourseMeetings({ sections, code, update }) {
  const { t } = SWBOT.i18n;
  const cls = classes();
  function change(i, mutate) {
    const copy = structuredClone(sections);
    mutate(copy[i]);
    update(copy);
  }
  return <fieldset className="space-y-3"><legend>{label('sections')}</legend>
    {sections.map(({ section, meetings }, i) => {
      const parts = section.split(',');
      function setPart(index, value) {
        parts[index] = '-N' + value;
        change(i, group => { group.section = parts.join(','); });
      }
      return <fieldset key={i} className="admin-data space-y-2">
        <legend>{label('group')} {i + 1}</legend>
        <div className="admin-form-grid">
          <label>{label('elective')}
            <select className={cls.input} value={parts[2].slice(2)} onChange={e => setPart(2, e.target.value)}>
              {['1','8','9','4','14'].map(k => <option key={k} value={k}>
                {({ 1: label('lecture'), 8: label('lab'), 9: label('tutorial') })[k] ?? '#' + k}
              </option>)}
            </select>
          </label>
          {['group', 'part'].map((key, j) => <label key={key}>{label(key)}
            <input className={cls.input} required={j === 0} pattern="[0-9]+" maxLength={12} value={parts[j+3].slice(2)}
              onChange={e => setPart(j+3, e.target.value)} />
          </label>)}
          <label>{label('term')}
            <select className={cls.input} value={meetings[0].term}
              onChange={e => change(i, g => g.meetings.forEach(m => { m.term = e.target.value; }))}>
              {terms.map(term => <option key={term}>{term}</option>)}
            </select>
          </label>
        </div>
        {meetings.map((m, j) => <div key={j} className="admin-form-grid">
          <label>{label('day')}
            <select className={cls.input} value={m.day} onChange={e => change(i, g => { g.meetings[j].day = e.target.value; })}>
              {days.map((day, n) => <option key={day} value={'יום ' + day}>{t('academic.day.' + n)}</option>)}
            </select>
          </label>
          {['start','end'].map(key => <label key={key}>{label(key)}
            <input className={cls.input} required type="time" value={m[key]}
              onChange={e => change(i, g => { g.meetings[j][key] = e.target.value; })} />
          </label>)}
          <button type="button" className={cls.btnGhost} onClick={() => meetings.length === 1
            ? update(sections.filter((_, n) => i !== n)) : change(i, g => g.meetings.splice(j, 1))}>{label('drop')}</button>
        </div>)}
        <button type="button" className={cls.btnGhost}
          onClick={() => change(i, g => g.meetings.push({ ...empty, term: meetings[0].term }))}>{label('addTime')}</button>
      </fieldset>;
    })}
    <button type="button" className={cls.btnGhost} onClick={() => update([...sections, {
      section: '-N' + code + ',-N1,-N1,-N' + (sections.length + 1) + ',-N1', meetings: [{ ...empty }],
    }])}>{label('addGroup')}</button>
  </fieldset>;
}
