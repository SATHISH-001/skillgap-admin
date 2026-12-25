import { useEffect, useState } from 'react';
import { api } from './api';

function useGet<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  useEffect(() => { api<T>(path).then(setData, (e) => setError(e.message)); }, [path]);
  const status = error ? <p className="error" role="alert">{error}</p> : !data && <p>Loading…</p>;
  return { data, status };
}

export function UserDetails({ id }: { id: string }) {
  const { data, status } = useGet<{ name: string; email: string; counts: Record<string, number> }>(`/admin/users/${id}`);
  return <section>{status}{data && <><h3>{data.name}</h3><p>{data.email}</p>
    <dl>{Object.entries(data.counts).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></>}</section>;
}

export function SkillGaps() {
  const { data, status } = useGet<{ skill: string; below: number; assessed: number; percent: number }[]>('/admin/analytics/skill-gaps');
  if (!data?.length) return <>{status}{data && <p>No assessed skill gaps yet.</p>}</>;
  return <div className="scroll"><table><thead><tr><th>Skill</th><th>Below target</th><th>Assessed learners</th><th>Share</th></tr></thead>
    <tbody>{data.map((r) => <tr key={r.skill}><td>{r.skill}</td><td>{r.below}</td><td>{r.assessed}</td><td>{r.percent}%</td></tr>)}</tbody></table></div>;
}

function Figures({ path }: { path: string }) {
  const { data, status } = useGet<Record<string, number | string | null>>(path);
  return <>{status}<dl>{Object.entries(data ?? {}).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v ?? 'No data'}</dd></div>)}</dl></>;
}
export const Dashboard = () => <Figures path="/admin/dashboard/summary" />;
export const AIUsage = () => <Figures path="/admin/ai/usage" />;

export function Activity() {
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [data, setData] = useState<{ total: number; items: { id: string; email: string; event_type: string; created_at: string }[] }>();
  const [error, setError] = useState('');
  useEffect(() => {
    const load = () => api<typeof data>(`/admin/activity?page=${page}${from && `&date_from=${from}`}`)
      .then((d) => { setData(d); setError(''); }, (e) => setError(e.message));
    load();
    const timer = setInterval(() => document.hidden || load(), 30000);
    return () => clearInterval(timer);
  }, [page, from]);
  return <>{error && <p className="error" role="alert">{error}</p>}
    <p><label>From <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label></p>
    <div className="scroll"><table><thead><tr><th>When (UTC)</th><th>User</th><th>Event</th></tr></thead>
      <tbody>{data?.items.map((a) => <tr key={a.id}><td>{a.created_at.slice(0, 16).replace('T', ' ')}</td><td>{a.email}</td><td>{a.event_type}</td></tr>)}</tbody></table></div>
    <p><button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button> Page {page}{' '}
      <button disabled={!data || page * 25 >= data.total} onClick={() => setPage(page + 1)}>Next</button></p></>;
}

export function AuditLogs() {
  const { data, status } = useGet<{ id: string; admin: string; action: string; detail: string; created_at: string }[]>('/admin/audit-logs');
  if (!data?.length) return <>{status}{data && <p>No admin actions recorded yet.</p>}</>;
  return <div className="scroll"><table><thead><tr><th>When (UTC)</th><th>Admin</th><th>Action</th><th>Detail</th></tr></thead>
    <tbody>{data.map((a) => <tr key={a.id}><td>{a.created_at.slice(0, 16).replace('T', ' ')}</td><td>{a.admin}</td><td>{a.action}</td><td>{a.detail}</td></tr>)}</tbody></table></div>;
}

type Row = Record<string, unknown> & { id: string };
const FIELDS: Record<string, string[]> = {
  skills: ['canonical_name', 'category'], careers: ['title', 'description'],
  resources: ['skill_id', 'title', 'url', 'difficulty'], questions: ['prompt', 'options', 'correct_index', 'topic'],
};

export function Content() {
  const [kind, setKind] = useState('skills');
  const [rows, setRows] = useState<Row[]>([]);
  const [edit, setEdit] = useState<Record<string, string>>();
  const [error, setError] = useState('');
  const load = () => api<Row[]>(`/admin/${kind === 'questions' ? 'question-bank' : kind}`).then(setRows, (e) => setError(e.message));
  useEffect(() => { setRows([]); setEdit(undefined); setError(''); load(); }, [kind]);
  const done = () => { setEdit(undefined); setError(''); load(); };
  const save = () => {
    const body: Record<string, unknown> = { ...edit };
    if (kind === 'questions') { body.options = edit!.options.split('\n').filter(Boolean); body.correct_index = Number(edit!.correct_index); }
    api(`/admin/${kind}${edit!.id ? `/${edit!.id}` : ''}`, edit!.id ? 'PUT' : 'POST', body).then(done, (e) => setError(e.message));
  };
  const open = (r: Row) => setEdit(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.isArray(v) ? v.join('\n') : String(v ?? '')])));
  return <><p><select aria-label="Content type" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.keys(FIELDS).map((k) => <option key={k}>{k}</option>)}</select>
    {kind === 'resources' && <button onClick={() => setEdit({ skill_id: '', title: '', url: '', difficulty: 'beginner' })}>Add resource</button>}</p>
    {error && <p className="error" role="alert">{error}</p>}
    {edit && <section>{FIELDS[kind].map((f) => <p key={f}><label>{f === 'options' ? 'options (one per line)' : f === 'correct_index' ? 'correct_index (first is 0)' : f}<br />
      <textarea rows={f === 'options' ? 4 : 1} value={edit[f] ?? ''} onChange={(e) => setEdit({ ...edit, [f]: e.target.value })} /></label></p>)}
      <button onClick={save}>Save</button> <button onClick={() => setEdit(undefined)}>Cancel</button></section>}
    <div className="scroll"><table><tbody>{rows.map((r) => <tr key={r.id}><td>{String(r.canonical_name ?? r.title ?? r.prompt)}</td><td>
      <button onClick={() => open(r)}>Edit</button> <button onClick={() => confirm(kind === 'questions' ? 'Archive this question?' : 'Delete this item?') && api(`/admin/${kind}/${r.id}`, 'DELETE').then(done, (e) => setError(e.message))}>{kind === 'questions' ? 'Archive' : 'Delete'}</button></td></tr>)}</tbody></table></div></>;
}

export function Reports() {
  const [name, setName] = useState('careers');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [error, setError] = useState('');
  useEffect(() => { setRows([]); api<Record<string, unknown>[]>(`/admin/analytics/${name}`).then(setRows, (e) => setError(e.message)); }, [name]);
  const download = async () => {
    const base = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1';
    const res = await fetch(`${base}/admin/reports/export?report=${name}`, { headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` } });
    if (!res.ok) return setError(`Export failed (${res.status})`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await res.blob());
    a.download = `${name}.csv`;
    a.click();
  };
  return <><p><select aria-label="Report" value={name} onChange={(e) => setName(e.target.value)}>{['careers', 'assessments', 'roadmaps', 'resumes', 'skill-gaps'].map((k) => <option key={k}>{k}</option>)}</select>
    <button onClick={download}>Download CSV</button></p>{error && <p className="error" role="alert">{error}</p>}
    {!rows.length ? <p>No data to show.</p> : <div className="scroll"><table><thead><tr>{Object.keys(rows[0]).map((k) => <th key={k}>{k}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{Object.values(r).map((v, j) => <td key={j}>{String(v ?? '')}</td>)}</tr>)}</tbody></table></div>}</>;
}
