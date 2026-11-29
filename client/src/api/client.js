import { t as tr } from '../i18n';
import { getUiLanguage } from '../i18n';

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
let activeClassroomIdProvider = null;

/** Se llama cuando el servidor rechaza la sesión (401) para cerrar sesión en el cliente. */
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

/** Devuelve el ID de la clase activa para adjuntar X-Classroom-Id automáticamente. */
export function setActiveClassroomIdProvider(fn) {
  activeClassroomIdProvider = fn;
}

export async function apiFetch(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    tokenOverride,
    skipAuth = false,
    skipClassroom = false,
    classroomId,
  } = options;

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

  if (!skipAuth && !skipClassroom && !finalHeaders['X-Classroom-Id']) {
    const activeId =
      classroomId !== undefined
        ? classroomId
        : typeof activeClassroomIdProvider === 'function'
          ? activeClassroomIdProvider()
          : null;
    if (activeId !== null && activeId !== undefined && activeId !== '') {
      finalHeaders['X-Classroom-Id'] = String(activeId);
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
    const msg = data?.error || data?.message || tr('Error HTTP {0}', [response.status]);
    throw new ApiError(msg, response.status, data);
  }

  return data;
}

export const api = {
  health: () => apiFetch('/api/health', { skipAuth: true }),
  me: (tokenOverride) => apiFetch('/api/me', { tokenOverride, skipClassroom: true }),
  login: (payload) => apiFetch('/api/auth/login', { method: 'POST', body: payload, skipAuth: true }),
  register: (payload) =>
    apiFetch('/api/auth/register', { method: 'POST', body: payload, skipAuth: true }),
  getClassrooms: () => apiFetch('/api/auth/classrooms', { skipAuth: true }),

  // Perfil y avatar
  updateProfile: (payload) =>
    apiFetch('/api/me/profile', { method: 'PATCH', body: payload, skipClassroom: true }),
  uploadAvatar: (dataUrl) =>
    apiFetch('/api/me/avatar', { method: 'PUT', body: { dataUrl }, skipClassroom: true }),
  deleteAvatar: () => apiFetch('/api/me/avatar', { method: 'DELETE', skipClassroom: true }),
  uploadBanner: (dataUrl) =>
    apiFetch('/api/me/banner', { method: 'PUT', body: { dataUrl }, skipClassroom: true }),
  deleteBanner: () => apiFetch('/api/me/banner', { method: 'DELETE', skipClassroom: true }),
  getUserProfile: (userId) => apiFetch(`/api/users/${userId}/profile`, { skipClassroom: true }),
  changePassword: (payload) =>
    apiFetch('/api/me/password', { method: 'POST', body: payload, skipClassroom: true }),

  // Clases (multi-clase)
  getMyClassrooms: () => apiFetch('/api/classrooms/mine', { skipClassroom: true }),
  createClassroom: (payload) =>
    apiFetch('/api/classrooms', { method: 'POST', body: payload, skipClassroom: true }),
  joinClassroom: (code) =>
    apiFetch('/api/classrooms/join', { method: 'POST', body: { code }, skipClassroom: true }),
  getClassroom: (id) => apiFetch(`/api/classrooms/${id}`, { skipClassroom: true }),
  updateClassroom: (id, payload) =>
    apiFetch(`/api/classrooms/${id}`, { method: 'PATCH', body: payload, skipClassroom: true }),
  deleteClassroom: (id) =>
    apiFetch(`/api/classrooms/${id}`, { method: 'DELETE', skipClassroom: true }),
  leaveClassroom: (id) =>
    apiFetch(`/api/classrooms/${id}/leave`, { method: 'POST', skipClassroom: true }),
  getClassroomMembers: (id) => apiFetch(`/api/classrooms/${id}/members`, { skipClassroom: true }),
  addClassroomMember: (id, username) =>
    apiFetch(`/api/classrooms/${id}/members`, { method: 'POST', body: { username }, skipClassroom: true }),
  removeClassroomMember: (id, userId) =>
    apiFetch(`/api/classrooms/${id}/members/${userId}`, { method: 'DELETE', skipClassroom: true }),

  getChallenges: () => apiFetch('/api/challenges'),
  getChallenge: (id) => apiFetch(`/api/challenges/${id}`),

  submitSolution: (payload) => apiFetch('/api/submissions', { method: 'POST', body: payload }),
  previewTrace: (payload) => apiFetch('/api/trace', { method: 'POST', body: payload }),
  toggleCodeView: (payload) =>
    apiFetch('/api/analytics/code-toggle', { method: 'POST', body: payload }),

  getChat: (challengeId) => apiFetch(`/api/chat/${challengeId}`),
  sendChat: (payload) => apiFetch('/api/chat', { method: 'POST', body: { uiLanguage: getUiLanguage(), ...payload } }),

  // Aula del alumno
  getActivities: () => apiFetch('/api/classroom/activities'),
  getLearningMemory: () => apiFetch('/api/classroom/memory'),
  getActivity: (assignmentId) => apiFetch(`/api/classroom/activities/${assignmentId}`),
  getMyGrades: () => apiFetch('/api/classroom/grades'),
  getClassmates: () => apiFetch('/api/classroom/classmates'),
  getPracticeTopics: () => apiFetch('/api/classroom/topics'),
  createPractice: (payload) =>
    apiFetch('/api/classroom/practice', { method: 'POST', body: { uiLanguage: getUiLanguage(), ...payload } }),

  // Modo juego: puntuación y clasificación de la clase
  sendGameScore: (gameId, payload) =>
    apiFetch(`/api/games/${gameId}/score`, { method: 'POST', body: payload }),
  getGameLeaderboard: (gameId, order = 'money') =>
    apiFetch(`/api/games/${gameId}/leaderboard?order=${order}`),

  // Temas y apuntes (profesor)
  getTopics: () => apiFetch('/api/topics'),
  getTopic: (id) => apiFetch(`/api/topics/${id}`),
  createTopic: (payload) => apiFetch('/api/topics', { method: 'POST', body: payload }),
  updateTopic: (id, payload) => apiFetch(`/api/topics/${id}`, { method: 'PATCH', body: payload }),
  deleteTopic: (id) => apiFetch(`/api/topics/${id}`, { method: 'DELETE' }),
  uploadTopicFile: (id, payload) => apiFetch(`/api/topics/${id}/files`, { method: 'POST', body: payload }),
  getTopicFile: (id, fileId) => apiFetch(`/api/topics/${id}/files/${fileId}`),
  deleteTopicFile: (id, fileId) => apiFetch(`/api/topics/${id}/files/${fileId}`, { method: 'DELETE' }),
  generateTopicExercises: (id, payload) =>
    apiFetch(`/api/topics/${id}/generate`, { method: 'POST', body: { uiLanguage: getUiLanguage(), ...payload } }),

  // Mensajes directos
  getContacts: () => apiFetch('/api/messages/contacts'),
  getUnreadCount: () => apiFetch('/api/messages/unread'),
  getThread: (userId) => apiFetch(`/api/messages/thread/${userId}`),
  sendMessage: (payload) => apiFetch('/api/messages', { method: 'POST', body: payload }),
  editMessage: (id, payload) => apiFetch(`/api/messages/${id}`, { method: 'PATCH', body: payload }),
  deleteMessage: (id) => apiFetch(`/api/messages/${id}`, { method: 'DELETE' }),

  // Profesor: alumnos, ejercicios, tareas y notas
  getTeacherClasses: () => apiFetch('/api/teacher/classes'),
  getTeacherStudents: () => apiFetch('/api/teacher/students'),
  getExercises: () => apiFetch('/api/teacher/exercises'),
  createExercise: (payload) => apiFetch('/api/teacher/exercises', { method: 'POST', body: payload }),
  createExerciseWithAi: (payload) => apiFetch('/api/teacher/exercises/ai', { method: 'POST', body: payload }),
  updateExercise: (id, payload) => apiFetch(`/api/teacher/exercises/${id}`, { method: 'PATCH', body: payload }),
  deleteExercise: (id) => apiFetch(`/api/teacher/exercises/${id}`, { method: 'DELETE' }),
  getAssignments: () => apiFetch('/api/teacher/assignments'),
  publishAssignment: (payload) => apiFetch('/api/teacher/assignments', { method: 'POST', body: payload }),
  deleteAssignment: (id) => apiFetch(`/api/teacher/assignments/${id}`, { method: 'DELETE' }),
  getAssignmentGrades: (id) => apiFetch(`/api/teacher/assignments/${id}/grades`),
  setGrade: (assignmentId, userId, payload) =>
    apiFetch(`/api/teacher/assignments/${assignmentId}/grades/${userId}`, { method: 'PUT', body: payload }),
  publishGrades: (id, published) =>
    apiFetch(`/api/teacher/assignments/${id}/publish-grades`, { method: 'POST', body: { published } }),

  getDashboardOverview: () => apiFetch('/api/dashboard/overview'),
  getDashboardStudent: (userId) => apiFetch(`/api/dashboard/student/${userId}`),
  createCustomChallenge: (payload) =>
    apiFetch('/api/dashboard/challenges', { method: 'POST', body: payload }),
  setPedagogy: (payload) =>
    apiFetch('/api/dashboard/pedagogy', { method: 'POST', body: payload }),
  sendTeacherHint: (payload) => apiFetch('/api/dashboard/hint', { method: 'POST', body: payload }),
  resetClassroomDemo: () => apiFetch('/api/dashboard/reset-demo', { method: 'POST' }),
  getTomorrowClassPlan: () =>
    apiFetch('/api/teacher/class-plan', { method: 'POST', body: { uiLanguage: getUiLanguage() } }),
  createDrillFromPlan: (payload) =>
    apiFetch('/api/teacher/class-plan/create-drill', { method: 'POST', body: payload }),

  getAdminUsers: () => apiFetch('/api/admin/users'),
  createAdminUser: (payload) => apiFetch('/api/admin/users', { method: 'POST', body: payload }),
  updateAdminUser: (id, payload) =>
    apiFetch(`/api/admin/users/${id}`, { method: 'PATCH', body: payload }),
  deleteAdminUser: (id) => apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' }),
  resetDemoData: () => apiFetch('/api/admin/reset-demo', { method: 'POST' }),
  getMaintenance: () => apiFetch('/api/admin/maintenance'),
  purgeData: (action) => apiFetch(`/api/admin/maintenance/purge/${action}`, { method: 'POST' }),
  createClass: (payload) => apiFetch('/api/admin/classes', { method: 'POST', body: payload }),
  deleteClass: (code) => apiFetch(`/api/admin/classes/${encodeURIComponent(code)}`, { method: 'DELETE' }),
};
