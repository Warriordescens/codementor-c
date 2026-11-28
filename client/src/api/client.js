const TOKEN_STORAGE_KEY = 'codementor_session_token';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Almacenamiento no disponible (modo privado): la sesión dura lo que la pestaña
  }
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

let unauthorizedHandler = null;

/** Se llama cuando el servidor rechaza la sesión (401) para cerrar sesión en el cliente. */
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export async function apiFetch(path, options = {}) {
  const { method = 'GET', body, headers = {}, tokenOverride, skipAuth = false } = options;

  const finalHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (!skipAuth) {
    const token = tokenOverride ?? getStoredToken();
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
    if (response.status === 401 && !skipAuth && typeof unauthorizedHandler === 'function') {
      unauthorizedHandler();
    }
    const msg = data?.error || data?.message || `Error HTTP ${response.status}`;
    throw new ApiError(msg, response.status, data);
  }

  return data;
}

export const api = {
  health: () => apiFetch('/api/health', { skipAuth: true }),
  me: (tokenOverride) => apiFetch('/api/me', { tokenOverride }),
  login: (payload) => apiFetch('/api/auth/login', { method: 'POST', body: payload, skipAuth: true }),
  register: (payload) =>
    apiFetch('/api/auth/register', { method: 'POST', body: payload, skipAuth: true }),
  getClassrooms: () => apiFetch('/api/auth/classrooms', { skipAuth: true }),

  getChallenges: () => apiFetch('/api/challenges'),
  getChallenge: (id) => apiFetch(`/api/challenges/${id}`),

  submitSolution: (payload) => apiFetch('/api/submissions', { method: 'POST', body: payload }),
  previewTrace: (payload) => apiFetch('/api/trace', { method: 'POST', body: payload }),
  toggleCodeView: (payload) =>
    apiFetch('/api/analytics/code-toggle', { method: 'POST', body: payload }),

  getChat: (challengeId) => apiFetch(`/api/chat/${challengeId}`),
  sendChat: (payload) => apiFetch('/api/chat', { method: 'POST', body: payload }),

  // Aula del alumno
  getActivities: () => apiFetch('/api/classroom/activities'),
  getActivity: (assignmentId) => apiFetch(`/api/classroom/activities/${assignmentId}`),
  getMyGrades: () => apiFetch('/api/classroom/grades'),
  getClassmates: () => apiFetch('/api/classroom/classmates'),

  // Mensajes directos
  getContacts: () => apiFetch('/api/messages/contacts'),
  getUnreadCount: () => apiFetch('/api/messages/unread'),
  getThread: (userId) => apiFetch(`/api/messages/thread/${userId}`),
  sendMessage: (payload) => apiFetch('/api/messages', { method: 'POST', body: payload }),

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
