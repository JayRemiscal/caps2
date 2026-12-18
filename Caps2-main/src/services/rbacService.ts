/**
 * Role-Based Access Control (RBAC) — single source of truth for all
 * role/permission checks in the CeSA Election System.
 *
 * Roles:  admin | principal | teacher | registrar | studentaffair | voter
 * Usage:  rbacService.can(role, 'view:dashboard')
 *         rbacService.canAccessModule(role, 'student-management')
 */

export type UserRole =
  | 'admin'
  | 'principal'
  | 'teacher'
  | 'registrar'
  | 'studentaffair'
  | 'voter';

export type Permission =
  // Module visibility
  | 'view:dashboard'
  | 'view:election-setup'
  | 'view:positions'
  | 'view:candidates'
  | 'view:students'
  | 'view:sub-admins'
  | 'view:form-officials'
  | 'view:ballot-setup'
  | 'view:monitoring'
  | 'view:results'
  | 'view:activity-logs'
  | 'view:teacher-dashboard'
  | 'view:registrar-dashboard'
  | 'view:info-requests'
  | 'view:studentaffair-dashboard'
  // Data mutation
  | 'edit:election'
  | 'edit:positions'
  | 'edit:candidates'
  | 'edit:students'
  | 'approve:candidates'
  | 'manage:sub-admins'
  | 'manage:form-officials'
  | 'manage:passwords'
  // Student-specific
  | 'vote'
  | 'apply:candidacy';

/** Permission sets per role — edit this table to change access control. */
const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: [
    'view:dashboard', 'view:election-setup', 'view:positions',
    'view:candidates', 'view:students', 'view:sub-admins', 'view:form-officials',
    'view:ballot-setup', 'view:monitoring', 'view:results', 'view:activity-logs',
    'edit:election', 'edit:positions', 'edit:candidates', 'edit:students',
    'approve:candidates', 'manage:sub-admins', 'manage:form-officials', 'manage:passwords',
  ],
  principal: [
    'view:dashboard', 'view:election-setup', 'view:positions',
    'view:candidates', 'view:students', 'view:sub-admins',
    'view:monitoring', 'view:results',
    'edit:candidates', 'approve:candidates',
  ],
  teacher: [
    'view:teacher-dashboard', 'view:results',
  ],
  registrar: [                   
    'view:registrar-dashboard', 'view:info-requests', 'view:results',
    'edit:students', 'manage:passwords',
  ],
  studentaffair: [
    'view:studentaffair-dashboard', 'view:results',
  ],
  voter: [
    'vote', 'apply:candidacy', 'view:results',
  ],
};

/** Module ID → required permission mapping. */
const MODULE_PERMISSION: Record<string, Permission> = {
  'dashboard':               'view:dashboard',
  'election':                'view:election-setup',
  'positions':               'view:positions',
  'candidate-management':    'view:candidates',
  'student-management':      'view:students',
  'sub-admin-management':    'view:sub-admins',
  'form-officials':          'view:form-officials',
  'password-management':     'manage:passwords',
  'approval':                'view:ballot-setup',
  'monitoring':              'view:monitoring',
  'post-election':           'view:results',
  'activity-logs':           'view:activity-logs',
  'teacher-dashboard':       'view:teacher-dashboard',
  'registrar-dashboard':     'view:registrar-dashboard',
  'info-requests':           'view:info-requests',
  'studentaffair-dashboard': 'view:studentaffair-dashboard',
  // Student portal modules
  'home':                    'vote',          // any voter can see home
  'pre-election':            'apply:candidacy',
  'voting':                  'vote',
  'profile':                 'vote',
};

export const rbacService = {
  /** Check if a role has a specific permission. */
  can(role: UserRole | string | null, permission: Permission): boolean {
    if (!role) return false;
    return ROLE_PERMISSIONS[role as UserRole]?.includes(permission) ?? false;
  },

  /** Check if a role is allowed to view a given module. */
  canAccessModule(role: UserRole | string | null, module: string): boolean {
    if (!role) return false;
    const required = MODULE_PERMISSION[module];
    if (!required) return false;
    return this.can(role, required);
  },

  /** Return the display label for a role. */
  getRoleLabel(role: UserRole | string | null): string {
    const labels: Record<string, string> = {
      admin:         'CeSA Admin',
      principal:     'Principal',
      teacher:       'Teacher',
      registrar:     'Registrar',
      studentaffair: 'Student Affairs',
      voter:         'Student Voter',
    };
    return labels[role as string] ?? 'Unknown Role';
  },

  /** Return the default landing module for a role immediately after login. */
  getDefaultModule(role: UserRole | string | null): string {
    const defaults: Record<string, string> = {
      admin:         'dashboard',
      principal:     'dashboard',
      teacher:       'teacher-dashboard',
      registrar:     'registrar-dashboard',
      studentaffair: 'studentaffair-dashboard',
      voter:         'home',
    };
    return defaults[role as string] ?? 'home';
  },
};
