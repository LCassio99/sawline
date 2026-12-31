import { reactive } from 'vue';

export type Role = 'OWNER' | 'OPERATOR';
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  workshopId: string;
  workshopName: string;
}
interface Session {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const BASE = `${import.meta.env.VITE_API_URL ?? ''}/api`;
const RT_KEY = 'sl.rt';

/**
 * Access token lives only in memory (not readable by other tabs or persisted).
 * The refresh token is kept in localStorage so a reload doesn't log you out — a documented
 * trade-off vs. an httpOnly cookie, chosen so the web app and API can live on different hosts.
 */
export const auth = reactive({ user: null as SessionUser | null, ready: false });
let accessToken: string | null = null;

const readRt = () => { try { return localStorage.getItem(RT_KEY); } catch { return null; } };
const writeRt = (t: string | null) => { try { t ? localStorage.setItem(RT_KEY, t) : localStorage.removeItem(RT_KEY); } catch { /* storage unavailable */ } };

function apply(s: Session) {
  accessToken = s.accessToken;
  writeRt(s.refreshToken);
  auth.user = s.user;
}
function clear() {
  accessToken = null;
  writeRt(null);
  auth.user = null;
}

// Single-flight refresh: ten requests failing with 401 at once trigger ONE refresh call.
let refreshing: Promise<boolean> | null = null;
function refresh(): Promise<boolean> {
  const rt = readRt();
  if (!rt) return Promise.resolve(false);
  refreshing ??= fetch(`${BASE}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }) })
    .then(async (r) => {
      if (!r.ok) { clear(); return false; }
      apply(await r.json());
      return true;
    })
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function send(path: string, init: RequestInit, retry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (res.status === 401 && retry && (await refresh())) return send(path, init, false);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = Array.isArray(body.message) ? body.message.join(', ') : body.message ?? res.statusText;
    throw new ApiError(res.status, msg);
  }
  return res;
}

export const api = {
  async get<T>(path: string): Promise<T> {
    return (await send(path, {})).json();
  },
  async post<T>(path: string, body?: unknown): Promise<T> {
    const res = await send(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
    return res.status === 204 ? (undefined as T) : res.json();
  },
  async put<T>(path: string, body: unknown): Promise<T> {
    return (await send(path, { method: 'PUT', body: JSON.stringify(body) })).json();
  },
  async patch<T>(path: string, body: unknown): Promise<T> {
    return (await send(path, { method: 'PATCH', body: JSON.stringify(body) })).json();
  },
  async del(path: string): Promise<void> {
    await send(path, { method: 'DELETE' });
  },
  /** Opens an authenticated file (PDF) in a new tab. */
  async open(path: string) {
    const tab = window.open('', '_blank'); // open synchronously, or popup blockers kick in
    const blob = await (await send(path, {})).blob();
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};

export const session = {
  async login(email: string, password: string) {
    apply(await api.post<Session>('/auth/login', { email, password }));
  },
  async register(data: { workshopName: string; name: string; email: string; password: string }) {
    apply(await api.post<Session>('/auth/register', data));
  },
  async logout() {
    await api.post('/auth/logout').catch(() => undefined);
    clear();
  },
  /** On page load: turn a stored refresh token back into a session. */
  async restore() {
    if (!auth.ready) {
      await refresh();
      auth.ready = true;
    }
  },
};
