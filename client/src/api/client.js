const DEMO_STORAGE_KEY = 'codementor_demo_user';

let tokenProvider = null;

export function setTokenProvider(fn) {
  tokenProvider = fn;
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function resolveToken() {
  if (typeof tokenProvider === 'function') {
    try {
      const token = await tokenProvider();
      if (token) return token;
    } catch {
      // Fallback handled below
    }
  }
  const demoUser = sessionStorage.getItem(DEMO_STORAGE_KEY);
  return demoUser ? `demo:${demoUser}` : null;
}

export async function apiFetch(path, options = {}) {
  const { method = 'GET', body, headers = {}, tokenOverride, skipAuth = false } = options;

  const finalHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (!skipAuth) {
    const token = tokenOverride ?? (await resolveToken());
    if (token) {
      finalHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let finalBody = body;
  if (body !== undefined && typeof body !== 'string') {
    finalHeaders['Content-Type'] = 'application/json';
    finalBody = JSON.stringify(body);
  }

  const response = await fetch(path, {
    method,
    headers: finalHeaders,
    body: finalBody,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (!response.ok) {
    const msg = data?.error || data?.message || `Error HTTP ${response.status}`;
    throw new ApiError(msg, response.status, data);
  }

  return data;
}

export const api = {
  health: () => apiFetch('/api/health', { skipAuth: true }),
  me: (tokenOverride) => apiFetch('/api/me', { tokenOverride }),

  getChallenges: () => apiFetch('/api/challenges'),
  getChallenge: (id) => apiFetch(`/api/challenges/${id}`),

  submitSolution: (payload) => apiFetch('/api/submissions', { method: 'POST', body: payload }),
  previewTrace: (payload) => apiFetch('/api/trace', { method: 'POST', body: payload }),
  toggleCodeView: (payload) =>
    apiFetch('/api/analytics/code-toggle', { method: 'POST', body: payload }),

  getChat: (challengeId) => apiFetch(`/api/chat/${challengeId}`),
  sendChat: (payload) => apiFetch('/api/chat', { method: 'POST', body: payload }),

  getDashboardOverview: () => apiFetch('/api/dashboard/overview'),
  getDashboardStudent: (userId) => apiFetch(`/api/dashboard/student/${userId}`),
  createCustomChallenge: (payload) =>
    apiFetch('/api/dashboard/challenges', { method: 'POST', body: payload }),
  setPedagogy: (payload) =>
    apiFetch('/api/dashboard/pedagogy', { method: 'POST', body: payload }),
  sendTeacherHint: (payload) => apiFetch('/api/dashboard/hint', { method: 'POST', body: payload }),
  resetClassroomDemo: () => apiFetch('/api/dashboard/reset-demo', { method: 'POST' }),

  getAdminUsers: () => apiFetch('/api/admin/users'),
  createAdminUser: (payload) => apiFetch('/api/admin/users', { method: 'POST', body: payload }),
  updateAdminUser: (id, payload) =>
    apiFetch(`/api/admin/users/${id}`, { method: 'PATCH', body: payload }),
  deleteAdminUser: (id) => apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' }),
  resetDemoData: () => apiFetch('/api/admin/reset-demo', { method: 'POST' }),
};
