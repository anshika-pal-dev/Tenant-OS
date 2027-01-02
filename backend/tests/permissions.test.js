const {
  ACTIONS,
  RESOURCES,
  ACTION_LIST,
  RESOURCE_LIST,
  WILDCARD_ALL,
  PERMISSIONS,
  ALL_PERMISSIONS,
  isValidResource,
  isValidAction,
  isValidPermission,
  formatPermission,
  expandPermission,
  expandPermissions,
  hasPermission,
} = require('../constants/permissions');

describe('permissions constants', () => {
  test('defines all 5 resources, 5 actions, and 25 canonical resource:action permissions', () => {
    expect(RESOURCE_LIST).toEqual(['users', 'roles', 'billing', 'projects', 'settings']);
    expect(ACTION_LIST).toEqual(['create', 'read', 'update', 'delete', 'manage']);
    expect(ALL_PERMISSIONS).toHaveLength(25);
    expect(WILDCARD_ALL).toBe('*');

    expect(PERMISSIONS.USERS.CREATE).toBe('users:create');
    expect(PERMISSIONS.ROLES.DELETE).toBe('roles:delete');
    expect(PERMISSIONS.BILLING.READ).toBe('billing:read');
    expect(PERMISSIONS.PROJECTS.UPDATE).toBe('projects:update');
    expect(PERMISSIONS.SETTINGS.MANAGE).toBe('settings:manage');

    expect(Object.isFrozen(ACTIONS)).toBe(true);
    expect(Object.isFrozen(RESOURCES)).toBe(true);
    expect(Object.isFrozen(PERMISSIONS)).toBe(true);
    expect(Object.isFrozen(PERMISSIONS.BILLING)).toBe(true);
    expect(Object.isFrozen(ALL_PERMISSIONS)).toBe(true);
  });

  test('validates and formats canonical resource and action pairs', () => {
    expect(isValidResource(' Billing ')).toBe(true);
    expect(isValidResource('unknown')).toBe(false);
    expect(isValidAction('READ')).toBe(true);
    expect(isValidAction('execute')).toBe(false);
    expect(isValidPermission('settings:update')).toBe(true);
    expect(isValidPermission(' BILLING:READ ')).toBe(true);
    expect(isValidPermission('billing:*')).toBe(false);

    expect(formatPermission(' Billing ', 'Read')).toBe('billing:read');
    expect(formatPermission('unknown', 'read')).toBeNull();
    expect(formatPermission('billing', 'unknown')).toBeNull();
  });
});

describe('wildcard expansion helpers', () => {
  test('expands global wildcards (* and *:*) to all 25 permissions', () => {
    expect(expandPermission('*')).toEqual(ALL_PERMISSIONS);
    expect(expandPermission(' *:* ')).toEqual(ALL_PERMISSIONS);
    expect(expandPermission('*:manage')).toEqual(ALL_PERMISSIONS);
  });

  test('expands resource wildcards such as billing:* and <resource>:manage', () => {
    expect(expandPermission('billing:*')).toEqual([
      'billing:create',
      'billing:read',
      'billing:update',
      'billing:delete',
      'billing:manage',
    ]);

    expect(expandPermission(' PROJECTS:MANAGE ')).toEqual([
      'projects:create',
      'projects:read',
      'projects:update',
      'projects:delete',
      'projects:manage',
    ]);
  });

  test('expands action wildcards (*:<action>) across all resources', () => {
    expect(expandPermission('*:read')).toEqual([
      'users:read',
      'roles:read',
      'billing:read',
      'projects:read',
      'settings:read',
    ]);
  });

  test('normalizes single valid permissions and ignores unknown or malformed tokens', () => {
    expect(expandPermission('  Users:Update  ')).toEqual(['users:update']);
    expect(expandPermission('')).toEqual([]);
    expect(expandPermission(null)).toEqual([]);
    expect(expandPermission(undefined)).toEqual([]);
    expect(expandPermission(123)).toEqual([]);
    expect(expandPermission('invalid')).toEqual([]);
    expect(expandPermission('unknown:read')).toEqual([]);
    expect(expandPermission('billing:hack')).toEqual([]);
    expect(expandPermission('billing:read:extra')).toEqual([]);
  });

  test('expandPermissions deduplicates overlapping rules and supports sets or strings', () => {
    expect(
      expandPermissions(['users:read', 'users:*', '  BILLING:READ ', 'bad:perm', null])
    ).toEqual([
      'users:read',
      'users:create',
      'users:update',
      'users:delete',
      'users:manage',
      'billing:read',
    ]);

    expect(expandPermissions(new Set(['*', 'roles:create']))).toEqual(ALL_PERMISSIONS);
    expect(expandPermissions('settings:read')).toEqual(['settings:read']);
    expect(expandPermissions(null)).toEqual([]);
  });

  test('hasPermission checks both (perms, action, resource) and (perms, permission)', () => {
    const managerPerms = ['users:read', 'users:create', 'projects:*', 'settings:manage'];

    expect(hasPermission(managerPerms, 'read', 'users')).toBe(true);
    expect(hasPermission(managerPerms, 'delete', 'projects')).toBe(true);
    expect(hasPermission(managerPerms, 'update', 'settings')).toBe(true);
    expect(hasPermission(managerPerms, 'settings:read')).toBe(true);

    expect(hasPermission(managerPerms, 'delete', 'users')).toBe(false);
    expect(hasPermission(managerPerms, 'read', 'billing')).toBe(false);
    expect(hasPermission(['*'], 'manage', 'billing')).toBe(true);
    expect(hasPermission(managerPerms, 'unknown', 'users')).toBe(false);
    expect(hasPermission(managerPerms, 'invalid')).toBe(false);
  });
});
