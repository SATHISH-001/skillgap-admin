import { ChangeEvent, useEffect, useState } from 'react';
import { api } from './api';
import { REGISTER_DEPARTMENTS, YEARS } from './constants';

type Q = { id?: string; q: string; options: string[]; answer: number; explanation: string; marks: number; negativeMarks: number };
type Exam = {
  id?: string; title: string; description: string; durationMinutes: number; status: string; testCode: string; maxAttempts: number;
  showCorrectAnswers: boolean; randomizeQuestions: boolean; randomizeOptions: boolean; questions: Q[];
  eligibility: { departments: string[]; years: string[]; registerNumbers: string[] }; attempts?: number; resultPublished?: boolean;
};
const question = (): Q => ({ q: '', options: ['', '', '', ''], answer: 0, explanation: '', marks: 1, negativeMarks: 0 });
const blank = (): Exam => ({
  title: '', description: '', durationMinutes: 30, status: 'DRAFT', testCode: '', maxAttempts: 1, showCorrectAnswers: false,
  randomizeQuestions: false, randomizeOptions: false, eligibility: { departments: [], years: [], registerNumbers: [] }, questions: [question()],
});

export function Exams() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [draft, setDraft] = useState<Exam | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await work(); } catch (e) { setMessage((e as Error).message); }
    setBusy(false);
  };
  const load = async () => setExams(await api<Exam[]>('/admin/exams'));
  useEffect(() => { attempt(load); }, []);

  const edit = (patch: Partial<Exam>) => setDraft((d) => d && { ...d, ...patch });
  const change = (i: number, patch: Partial<Q>) => edit({ questions: draft!.questions.map((q, n) => (n === i ? { ...q, ...patch } : q)) });
  const status = message && <p role="status">{message}</p>;

  if (!draft) {
    const publish = (t: Exam) => confirm(`${t.resultPublished ? 'Hide' : 'Calculate and publish'} results for ${t.title}?`) && attempt(async () => {
      const r = await api<{ results: number }>(`/admin/exams/${t.id}/publish?on=${!t.resultPublished}`, 'POST');
      await load(); setMessage(t.resultPublished ? 'Results hidden.' : `Published ${r.results} results.`);
    });
    return <>
      <p><button onClick={() => { setMessage(''); setDraft(blank()); }}>Create exam</button></p>
      {status}
      <div className="scroll"><table><thead><tr><th>Exam</th><th>Test code</th><th>Status</th><th>Attempts</th><th>Actions</th></tr></thead><tbody>
        {exams.map((t) => <tr key={t.id}><td>{t.title}</td><td>{t.testCode}</td><td>{t.status}</td><td>{t.attempts}</td><td>
          <button onClick={() => { setMessage(''); setDraft({ ...blank(), ...t }); }}>Edit</button>{' '}
          <button disabled={busy} onClick={() => publish(t)}>{t.resultPublished ? 'Hide results' : 'Publish results'}</button>{' '}
          <button disabled={busy} onClick={() => confirm(`Delete ${t.title}?`) && attempt(async () => { await api(`/admin/exams/${t.id}`, 'DELETE'); await load(); })}>Delete</button>
        </td></tr>)}
      </tbody></table></div>
    </>;
  }

  const frozen = !!draft.attempts;
  const upload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    e.target.value = '';
    attempt(async () => {
      const rows = await api<Q[]>('/admin/aptitude/excel', 'POST', form);
      edit({ questions: [...draft.questions.filter((q) => q.q), ...rows.map((r) => ({ ...question(), ...r }))] });
    });
  };
  const save = () => attempt(async () => {
    const { id, attempts, resultPublished, ...body } = draft;
    await api(id ? `/admin/exams/${id}` : '/admin/exams', id ? 'PUT' : 'POST', body);
    setDraft(null); await load(); setMessage('Exam saved.');
  });
  const group = (label: string, key: 'departments' | 'years', all: readonly string[]) => <fieldset>
    <legend>{label} (none ticked means everyone)</legend>
    {all.map((o) => <label key={o}><input type="checkbox" checked={draft.eligibility[key].includes(o)}
      onChange={(e) => edit({ eligibility: { ...draft.eligibility, [key]: e.target.checked ? [...draft.eligibility[key], o] : draft.eligibility[key].filter((x) => x !== o) } })} /> {o}</label>)}
  </fieldset>;

  return <>
    <fieldset><legend>Exam</legend>
      <input placeholder="Title" value={draft.title} onChange={(e) => edit({ title: e.target.value })} />
      <textarea placeholder="Description" value={draft.description} onChange={(e) => edit({ description: e.target.value })} />
      <label>Test code <input placeholder="Blank to generate" value={draft.testCode} onChange={(e) => edit({ testCode: e.target.value.toUpperCase() })} /></label>
      <label>Minutes <input type="number" min={1} value={draft.durationMinutes} onChange={(e) => edit({ durationMinutes: Number(e.target.value) })} /></label>
      <label>Attempts allowed <input type="number" min={1} max={10} value={draft.maxAttempts} onChange={(e) => edit({ maxAttempts: Number(e.target.value) })} /></label>
      <label>Status <select value={draft.status} onChange={(e) => edit({ status: e.target.value })}><option>DRAFT</option><option>PUBLISHED</option></select></label>
      {([['showCorrectAnswers', 'Show correct answers with results'], ['randomizeQuestions', 'Shuffle questions'], ['randomizeOptions', 'Shuffle options']] as const).map(([k, label]) =>
        <label key={k}><input type="checkbox" checked={draft[k]} onChange={(e) => edit({ [k]: e.target.checked })} /> {label}</label>)}
    </fieldset>
    {group('Departments', 'departments', REGISTER_DEPARTMENTS)}
    {group('Years', 'years', YEARS)}
    <p><input placeholder="Extra register numbers, comma separated" value={draft.eligibility.registerNumbers.join(',')}
      onChange={(e) => edit({ eligibility: { ...draft.eligibility, registerNumbers: e.target.value ? e.target.value.split(',') : [] } })} /></p>
    {frozen ? <p>Students have attempted this exam, so its questions are locked.</p>
      : <p><label>Upload Excel (.xlsx): <input type="file" accept=".xlsx" onChange={upload} /></label></p>}
    <fieldset disabled={frozen}><legend>Questions</legend>
      {draft.questions.map((q, i) => <fieldset key={i}><legend>Question {i + 1}</legend>
        <textarea placeholder="Question" value={q.q} onChange={(e) => change(i, { q: e.target.value })} />
        {q.options.map((o, n) => <label key={n}><input type="radio" name={`key-${i}`} checked={q.answer === n} onChange={() => change(i, { answer: n })} />
          <input placeholder={`Option ${'ABCDEF'[n]}`} value={o} onChange={(e) => change(i, { options: q.options.map((x, m) => (m === n ? e.target.value : x)) })} /></label>)}
        <input placeholder="Explanation" value={q.explanation} onChange={(e) => change(i, { explanation: e.target.value })} />
        <label>Marks <input type="number" step="0.5" value={q.marks} onChange={(e) => change(i, { marks: Number(e.target.value) })} /></label>
        <label>Negative <input type="number" step="0.25" value={q.negativeMarks} onChange={(e) => change(i, { negativeMarks: Number(e.target.value) })} /></label>
        <button onClick={() => edit({ questions: draft.questions.filter((_, n) => n !== i) })}>Remove question</button>
      </fieldset>)}
      <button onClick={() => edit({ questions: [...draft.questions, question()] })}>Add question</button>
    </fieldset>
    {status}
    <p><button type="submit" disabled={busy || !draft.title} onClick={save}>Save exam</button>{' '}
      <button onClick={() => { setDraft(null); setMessage(''); }}>Cancel</button></p>
  </>;
}
