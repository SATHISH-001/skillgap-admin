import { ChangeEvent, useEffect, useState } from 'react';
import { api } from './api';

type Q = { q: string; options: string[]; answer: number; explanation: string };
type Test = { id?: string; kind: 'practice' | 'mock'; category: string; topic: string; minutes: number; questions: Q[] };

const CATEGORIES = ['Quantitative', 'Logical reasoning', 'Verbal ability', 'Data interpretation'];
const blank = (): Q => ({ q: '', options: ['', '', '', ''], answer: 0, explanation: '' });

export function Aptitude() {
  const [tests, setTests] = useState<Test[]>([]);
  const [draft, setDraft] = useState<Test | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await work(); } catch (e) { setMessage((e as Error).message); }
    setBusy(false);
  };
  const load = async () => setTests(await api<Test[]>('/admin/aptitude/sets'));
  useEffect(() => { attempt(load); }, []);

  const create = (kind: Test['kind']) => setDraft({ kind, category: CATEGORIES[0], topic: '', minutes: 10, questions: [blank()] });
  const edit = (patch: Partial<Test>) => setDraft((d) => d && { ...d, ...patch });
  const change = (i: number, patch: Partial<Q>) => edit({ questions: draft!.questions.map((q, n) => (n === i ? { ...q, ...patch } : q)) });

  const upload = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    attempt(async () => {
      const rows = await api<Q[]>('/admin/aptitude/excel', 'POST', form);
      edit({ questions: [...draft!.questions.filter((q) => q.q), ...rows] });
      setMessage(`${rows.length} questions loaded. Check them, then press Save test.`);
      input.value = '';
    });
  };

  const save = () => attempt(async () => {
    const { id, ...body } = draft!;
    await api(id ? `/admin/aptitude/sets/${id}` : '/admin/aptitude/sets', id ? 'PUT' : 'POST', body);
    setDraft(null); await load(); setMessage('Test saved.');
  });

  const status = message && <p role="status">{message}</p>;

  if (!draft) {
    return <>
      <p><button onClick={() => create('practice')}>Add practice test</button> <button onClick={() => create('mock')}>Add mock test</button></p>
      {status}
      <div className="scroll"><table><thead><tr><th>Test</th><th>Type</th><th>Category</th><th>Questions</th><th>Actions</th></tr></thead><tbody>
        {tests.map((t) => <tr key={t.id}><td>{t.topic}</td><td>{t.kind}</td><td>{t.category}</td><td>{t.questions.length}</td><td>
          <button onClick={() => { setMessage(''); setDraft(t); }}>Edit</button> <button disabled={busy} onClick={() => confirm(`Delete ${t.topic}?`) &&
            attempt(async () => { await api(`/admin/aptitude/sets/${t.id}`, 'DELETE'); await load(); })}>Delete</button></td></tr>)}
      </tbody></table></div>
    </>;
  }

  return <>
    <p>
      <input placeholder="Test title" value={draft.topic} onChange={(e) => edit({ topic: e.target.value })} />{' '}
      <select value={draft.category} onChange={(e) => edit({ category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>{' '}
      <input type="number" min={1} max={180} value={draft.minutes} aria-label="Minutes" onChange={(e) => edit({ minutes: Number(e.target.value) })} /> minutes
    </p>
    <p><label>Upload Excel (.xlsx): <input type="file" accept=".xlsx" onChange={upload} disabled={busy} /></label><br />
      First row: question, option_a, option_b, option_c, option_d, answer (A to D), explanation</p>
    {draft.questions.map((q, i) => <fieldset key={i}>
      <legend>Question {i + 1}</legend>
      <textarea placeholder="Question" value={q.q} onChange={(e) => change(i, { q: e.target.value })} />
      {q.options.map((o, n) => <label key={n}>
        <input type="radio" name={`answer-${i}`} checked={q.answer === n} onChange={() => change(i, { answer: n })} />{' '}
        <input placeholder={`Option ${'ABCDEF'[n]}`} value={o} onChange={(e) => change(i, { options: q.options.map((x, m) => (m === n ? e.target.value : x)) })} />
      </label>)}
      <input placeholder="Explanation" value={q.explanation} onChange={(e) => change(i, { explanation: e.target.value })} />
      <button onClick={() => edit({ questions: draft.questions.filter((_, n) => n !== i) })}>Remove question</button>
    </fieldset>)}
    {status}
    <p><button onClick={() => edit({ questions: [...draft.questions, blank()] })}>Add question</button>{' '}
      <button type="submit" disabled={busy || !draft.topic || !draft.questions.length} onClick={save}>{busy ? 'Working…' : 'Save test'}</button>{' '}
      <button onClick={() => { setDraft(null); setMessage(''); }}>Cancel</button></p>
  </>;
}
