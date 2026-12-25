import { FormEvent, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import { Content, Reports, Activity, AIUsage, Dashboard, AuditLogs, SkillGaps, UserDetails } from './pages';
import { Aptitude } from './aptitude';
import { Exams } from './exams';
import { ExamStudents, Monitor } from './monitor';
import './index.css';

type User = { id: string; name: string; email: string; role: string; is_active: boolean };
type Skill = { id: string; canonical_name: string; category: string };
type Question = { id: string; prompt: string; options: string[]; correct_index: number; topic: string };

function useData<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const load = useCallback(() => api<T>(path).then((d) => { setData(d); setError(''); }, (e) => setError(e.message)), [path]);
  useEffect(() => { load(); }, [load]);
  const run = (p: Promise<unknown>) => p.then(load, (e) => setError(e.message));
  const status = error ? <p className="error" role="alert">{error}</p> : !data && <p>Loading…</p>;
  return { data, status, run };
}

function Users() {
  const { data, status, run } = useData<User[]>('/admin/users?limit=200');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState('');
  const rows = data?.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  return <>{status}<p><input placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} /></p>
    <div className="scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Access</th></tr></thead><tbody>
      {rows?.map((u) => <tr key={u.id}><td><button onClick={() => setSelected(u.id)}>{u.name}</button></td><td>{u.email}</td><td>{u.role}</td><td>
        <button onClick={() => confirm(`${u.is_active ? 'Disable' : 'Enable'} ${u.email}?`) && run(api(`/admin/users/${u.id}?active=${!u.is_active}`, 'PATCH'))}>
          {u.is_active ? 'Disable' : 'Enable'}</button></td></tr>)}
    </tbody></table></div>
    {selected && <UserDetails key={selected} id={selected} />}</>;
}

function Skills() {
  const { data, status, run } = useData<Skill[]>('/skills');
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    run(api('/admin/skills', 'POST', Object.fromEntries(new FormData(form))).then(() => form.reset()));
  };
  return <>{status}<form onSubmit={add}><input name="canonical_name" placeholder="Skill name" required /><input name="category" placeholder="Category" required /><button>Add skill</button></form>
    <div className="scroll"><table><tbody>{data?.map((s) => <tr key={s.id}><td>{s.canonical_name}</td><td>{s.category}</td></tr>)}</tbody></table></div></>;
}

function Questions() {
  const { data, status, run } = useData<Question[]>('/admin/questions');
  return <>{status}{data?.length === 0 && <p>No questions waiting for review.</p>}
    {data?.map((q) => <section key={q.id}><h3>{q.prompt}</h3><p>{q.topic}</p>
      <ul>{q.options.map((o, i) => <li key={i}>{i === q.correct_index ? <strong>{o} (correct)</strong> : o}</li>)}</ul>
      <button onClick={() => run(api(`/admin/questions/${q.id}/approve`, 'POST'))}>Approve question</button></section>)}</>;
}

function Notify() {
  const [message, setMessage] = useState('');
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!confirm('Send this to all active students?')) return;
    try {
      const r = await api<{ sent: number }>('/admin/notifications', 'POST', Object.fromEntries(new FormData(form)));
      setMessage(`Sent to ${r.sent} students.`);
      form.reset();
    } catch (err) { setMessage((err as Error).message); }
  };
  return <><form onSubmit={send}><input name="title" placeholder="Title" maxLength={100} required /><input name="body" placeholder="Message" maxLength={500} required /><button>Send notification</button></form><p role="status">{message}</p></>;
}

const PAGES = { Overview: Dashboard, Users, Aptitude, 'Monitored exams': Exams, 'Exam monitor': Monitor, 'Exam students': ExamStudents, Skills, 'Question review': Questions, Notifications: Notify, 'Skill gaps': SkillGaps, 'Audit log': AuditLogs, Activity, 'AI usage': AIUsage, Content, Reports };

function Login({ done }: { done: () => void }) {
  const [error, setError] = useState('');
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      const r = await api<{ access_token: string; user: { role: string } }>('/admin/auth/login', 'POST', Object.fromEntries(new FormData(e.currentTarget)));
      if (r.user.role !== 'admin') return setError('This account is not an admin.');
      sessionStorage.setItem('token', r.access_token);
      done();
    } catch (err) { setError((err as Error).message); }
  };
  return <form className="login" onSubmit={submit}><h1>SkillGap admin</h1>
    <input name="email" type="email" placeholder="Email" required /><input name="password" type="password" placeholder="Password" required />
    <button>Sign in</button>{error && <p className="error" role="alert">{error}</p>}</form>;
}

function App() {
  const [signedIn, setSignedIn] = useState(!!sessionStorage.getItem('token'));
  const [page, setPage] = useState<keyof typeof PAGES>('Overview');
  if (!signedIn) return <Login done={() => setSignedIn(true)} />;
  const Page = PAGES[page];
  return <><nav>{(Object.keys(PAGES) as (keyof typeof PAGES)[]).map((p) => <button key={p} aria-current={p === page ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>)}
    <button onClick={() => { sessionStorage.clear(); setSignedIn(false); }}>Sign out</button></nav>
    <main><h1>{page}</h1><Page /></main></>;
}

createRoot(document.getElementById('root')!).render(<App />);
