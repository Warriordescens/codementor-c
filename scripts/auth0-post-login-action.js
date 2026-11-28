/**
 * Auth0 Post-Login Action — CodeMentor C
 *
 * Copia y pega este código en Auth0 Dashboard:
 *   Actions -> Triggers -> post-login -> (+) Create Custom Action
 *   Nombre: Inject CodeMentor Role | Runtime: Node 22
 *   Luego haz Deploy, arrástrala al flujo post-login y pulsa Apply.
 *
 * Claims inyectados:
 *   - https://codementor.local/role  (ID Token + Access Token)
 *   - https://codementor.local/email (Access Token)
 *   - https://codementor.local/name  (Access Token)
 */
exports.onExecutePostLogin = async (event, api) => {
  const roleClaim = 'https://codementor.local/role';

  // Prioridad: 1) Auth0 RBAC Roles, 2) app_metadata.role, 3) 'student' por defecto
  const assignedRoles = event.authorization?.roles || [];
  let role = 'student';

  if (assignedRoles.includes('admin')) {
    role = 'admin';
  } else if (assignedRoles.includes('teacher')) {
    role = 'teacher';
  } else if (assignedRoles.includes('student')) {
    role = 'student';
  } else if (event.user.app_metadata?.role) {
    role = event.user.app_metadata.role;
  }

  // Inyectar rol en ID Token (frontend) y Access Token (backend)
  api.idToken.setCustomClaim(roleClaim, role);
  api.accessToken.setCustomClaim(roleClaim, role);

  // Inyectar email y nombre en el Access Token para vincular cuentas en el backend
  if (event.user.email) {
    api.accessToken.setCustomClaim('https://codementor.local/email', event.user.email);
  }
  if (event.user.name) {
    api.accessToken.setCustomClaim('https://codementor.local/name', event.user.name);
  }
};
