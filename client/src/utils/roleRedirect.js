const ROLE_DASHBOARD_PATHS = {
  PATIENT: '/patient',
  DOCTOR: '/doctor',
  ADMIN: '/admin',
};

/**
 * Map a server-returned user role to its dashboard route.
 * Returns null if the role is missing or unrecognized.
 */
export function getDashboardPath(role) {
  return ROLE_DASHBOARD_PATHS[role] ?? null;
}
