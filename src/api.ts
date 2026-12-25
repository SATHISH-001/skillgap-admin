const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1';

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = sessionStorage.getItem('token');
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(!(body instanceof FormData) && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && token) { sessionStorage.clear(); location.reload(); }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message ?? data?.message ?? `Request failed (${res.status})`);
  return data as T;
}
