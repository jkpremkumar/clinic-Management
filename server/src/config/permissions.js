// Single source of truth for role permissions. Backend enforces these on every route.
export const ROLES = { DOCTOR: 'doctor', RECEPTIONIST: 'receptionist', WORKER: 'worker' };

export const PERMISSIONS = {
  'clinic:read': ['doctor', 'receptionist', 'worker'],
  'clinic:update': ['doctor'],
  'patient:register': ['doctor', 'receptionist'],
  'patient:read_basic': ['doctor', 'receptionist', 'worker'],   // worker: read-only, no medical details
  'patient:read_issue': ['doctor', 'receptionist'],
  'patient:read_medical': ['doctor'],
  'patient:delete': ['doctor'],
  'visit:write': ['doctor'],
  'staff:manage': ['doctor'],
  'reports:read': ['doctor'],
  'ai:use': ['doctor'],
};

export const can = (role, permission) => !!PERMISSIONS[permission]?.includes(role);
