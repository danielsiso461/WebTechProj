import { useState, useRef, useEffect } from 'react';
import { classes } from '../shared.js';
import { fields, validCourse, sameScope } from '../services/courseEdit.mjs';
import { label } from './courseLabels.js';
import CourseMeetings from './CourseMeetings.jsx';

const numbers = ['semester','credits','lecture','tutorial','lab'];
const lists = ['lecturers','prerequisites','corequisites'];
const keys = ['code', ...fields.slice(2), 'lecturers', 'sections'];

function format(value, key) {
  const { t } = SWBOT.i18n;
  if (value == null) return t('courses.unknown');
  if (typeof value === 'boolean') return t(value ? 'academic.elective' : 'academic.required');
  if (!Array.isArray(value)) return String(value);
  if (!value.length) return '∅';
  if (key !== 'sections') return value.join(', ');
  return value.map(({ section, meetings }) => section + '\n' +
    meetings.map(m => [m.term, m.day, m.start + '–' + m.end].join(' · ')).join('\n')).join('\n');
}

export default function CourseEditor({ initial, revision, close }) {
  const [draft, setDraft] = useState(() => {
    const row = { ...initial };
    for (const key of lists) {
      row[key] = initial?.[key]?.join(', ') ?? '';
      if (initial?.[key]?.length === 0 && key !== 'lecturers') row[key] = '-';
    }
    return row;
  });
  const [action, setAction] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    if (action && !dialog.current.open) dialog.current.showModal();
    if (!action) dialog.current.close();
  }, [action]);
  const cls = classes();
  const { t } = SWBOT.i18n;
  const programs = SWBOT.api.academicPrograms();
  const index = initial ? programs.findIndex(p => sameScope(p, initial)) : draft.scope ?? 0;
  const program = programs[index];
  const scope = p => t('department.' + p.department) + ' · ' + p.academicYear;
  const set = (key, value) => setDraft(row => ({ ...row, [key]: value }));
  function preview(remove) {
    setError('');
    if (remove) return setAction({ after: null, title: 'remove' });
    const after = { department: program.department, academicYear: program.academicYear };
    for (const key of keys) {
      const value = draft[key];
      if (lists.includes(key)) {
        after[key] = !value.trim() && key !== 'lecturers' ? null :
          value.trim() === '-' ? [] : value.split(/[,،]/).map(s => s.trim()).filter(Boolean);
      } else if (numbers.includes(key)) {
        after[key] = value == null || value === '' ? null : Number(value);
      } else if (key === 'sections') {
        after.sections = (value ?? []).map(group => ({
          ...group, section: ['-N' + draft.code, ...group.section.split(',').slice(1)].join(','),
        }));
      } else after[key] = value === '' ? null : value ?? null;
    }
    if (!initial && SWBOT.api.course(after.code)?.curricula.some(row => sameScope(row, after))) return setError('conflict');
    if (!validCourse(after, programs)) return setError('invalid');
    if (initial && keys.every(k => JSON.stringify(initial[k]) === JSON.stringify(after[k]))) return setError('unchanged');
    setAction({ after, title: initial ? 'edit' : 'add' });
  }
  async function save() {
    if (pending) return;
    setPending(true);
    const result = await SWBOT.api.changeCourse({ before: initial, after: action.after, revision });
    setPending(false);
    setAction(null);
    if (result.error) setError(result.error);
    else close(true);
  }
  return <section className="admin-data space-y-3">
    <h3 className={cls.h2}>{label(initial ? 'edit' : 'add')}</h3>
    <form className="space-y-3" onSubmit={event => {
      event.preventDefault();
      preview(false);
    }}>
      <p>{label('tip')}</p>
      <div className="admin-form-grid">
        <label>{label('scope')}
          <select className={cls.input} disabled={Boolean(initial)} value={index} onChange={e => set('scope', Number(e.target.value))}>
            {programs.map((p,i) => <option key={i} value={i}>{scope(p)}</option>)}
          </select>
        </label>
        {keys.filter(k => k !== 'sections').map(key => <label key={key}>{label(key)}
          {key === 'elective' ? <select className={cls.input} value={draft[key] ?? ''}
            onChange={e => set(key, e.target.value === '' ? null : e.target.value === 'true')}>
            {[null,false,true].map(v => <option key={String(v)} value={v ?? ''}>{format(v)}</option>)}
          </select> : <input className={cls.input} value={draft[key] ?? ''} disabled={key === 'code' && Boolean(initial)}
            required={['code','name'].includes(key)} type={numbers.includes(key) ? 'number' : 'text'}
            step="any" onChange={e => set(key, e.target.value)} />}
        </label>)}
      </div>
      <CourseMeetings sections={draft.sections ?? []} code={draft.code ?? ''} update={value => set('sections', value)} />
      {error && <p role="alert">{label(error)}</p>}
      <button className={cls.btnGhost}>{label('preview')}</button>
      {initial && <button type="button" className={cls.btnGhost} onClick={() => preview(true)}>{label('remove')}</button>}
      <button type="button" className={cls.btnGhost} onClick={() => close(false)}>{label('cancel')}</button>
    </form>
    <dialog className="rounded-xl p-5 max-w-3xl w-full m-auto max-h-[85vh] overflow-y-auto backdrop:bg-slate-900/50" ref={dialog}
      onCancel={event => {
        event.preventDefault();
        if (!pending) setAction(null);
      }} aria-labelledby="change-title">
      {action && <>
        <h3 id="change-title" className={cls.h2}>{label(action.title)} · {scope(program)}</h3>
        <p>{label('notice')}</p>
        <table className="table-fixed w-full text-start">
          <thead><tr>{['field','before','after'].map(k => <th key={k}>{label(k)}</th>)}</tr></thead>
          <tbody>{keys.filter(k => !initial || !action.after || ['code','name'].includes(k) ||
            JSON.stringify(initial[k]) !== JSON.stringify(action.after[k])).map(k => <tr className="border-b" key={k}>
              <th>{label(k)}</th>
              {[initial, action.after].map((row,i) => <td key={i} className="whitespace-pre-wrap break-words p-2">
                <bdi>{row ? format(row[k], k) : '—'}</bdi>
              </td>)}
            </tr>)}</tbody>
        </table>
        <button type="button" className={cls.btnGhost} disabled={pending} onClick={() => setAction(null)}>{label('cancel')}</button>
        <button type="button" className={cls.btnGhost} disabled={pending} onClick={save}>{label('save')}</button>
      </>}
    </dialog>
  </section>;
}
