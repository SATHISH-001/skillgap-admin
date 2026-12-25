import { useEffect, useState } from 'react';
import { api } from './api';

type Live = { id: string; name: string; test: string; answered: number; total: number; violations: number; network?: { level: string; rtt: number; at: number } };
type Request = { id: string; candidateName: string; testTitle: string; reason: string };
type Student = { uid: string; email: string; displayName: string; registerNumber: string; department: string; year: string; disabled: boolean };

export function Monitor() {
  const [data, setData] = useState<{ requests: Request[]; live: Live[] }>({ requests: [], live: [] });
  const [error, setError] = useState('');
  const load = () => api<typeof data>('/admin/exams/monitor/live').then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, []);
  const review = async (id: string, approve: boolean) => {
    const extra = approve ? prompt('Extra minutes to add', '0') : '0';
    if (extra === null) return;
    try { await api(`/admin/exams/monitor/resume/${id}`, 'POST', { approve, extraMinutes: Number(extra) || 0 }); load(); }
    catch (e) { setError((e as Error).message); }
  };
  return <>
    {error && <p role="alert">{error}</p>}
    <h2>Resume requests</h2>
    <div className="scroll"><table><tbody>
      {data.requests.map((r) => <tr key={r.id}><td>{r.candidateName}</td><td>{r.testTitle}</td><td>{r.reason}</td><td>
        <button onClick={() => review(r.id, true)}>Approve</button> <button onClick={() => review(r.id, false)}>Reject</button></td></tr>)}
      {!data.requests.length && <tr><td>No pending requests.</td></tr>}
    </tbody></table></div>
    <h2>Exams in progress</h2>
    <div className="scroll"><table><thead><tr><th>Student</th><th>Exam</th><th>Answered</th><th>Network</th><th>Violations</th></tr></thead><tbody>
      {data.live.map((a) => <tr key={a.id}><td>{a.name}</td><td>{a.test}</td><td>{a.answered}/{a.total}</td>
        <td>{!a.network || Date.now() - a.network.at > 90000 ? 'No signal' : `${a.network.level} (${a.network.rtt} ms)`}</td><td>{a.violations}</td></tr>)}
    </tbody></table></div>
  </>;
}

export function ExamStudents() {
  const [list, setList] = useState<Student[]>([]);
  const [edit, setEdit] = useState<Student | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const load = () => api<Student[]>('/admin/exams/students/list').then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const save = async (s: Student) => {
    const { uid, email, ...body } = s;
    try { await api(`/admin/exams/students/${uid}`, 'PUT', body); setEdit(null); setError(''); load(); }
    catch (e) { setError((e as Error).message); }
  };
  return <>
    <input placeholder="Search name, email or register number" value={search} onChange={(e) => setSearch(e.target.value)} />
    {error && <p role="alert">{error}</p>}
    {edit && <p>{(['displayName', 'registerNumber', 'department', 'year'] as const).map((k) =>
      <input key={k} aria-label={k} value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />)}
      <button onClick={() => save(edit)}>Save</button> <button onClick={() => setEdit(null)}>Cancel</button></p>}
    <div className="scroll"><table><thead><tr><th>Name</th><th>Register number</th><th>Department</th><th>Year</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      {list.filter((s) => `${s.displayName} ${s.email} ${s.registerNumber}`.toLowerCase().includes(search.toLowerCase())).map((s) =>
        <tr key={s.uid}><td>{s.displayName}<br />{s.email}</td><td>{s.registerNumber}</td><td>{s.department}</td><td>{s.year}</td>
          <td>{s.disabled ? 'Blocked' : 'Active'}</td><td><button onClick={() => setEdit(s)}>Edit</button>{' '}
          <button onClick={() => confirm(`${s.disabled ? 'Unblock' : 'Block'} ${s.displayName}?`) && save({ ...s, disabled: !s.disabled })}>{s.disabled ? 'Unblock' : 'Block'}</button></td></tr>)}
    </tbody></table></div>
  </>;
}
