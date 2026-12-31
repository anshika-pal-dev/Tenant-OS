const { can, getUserPermissions, loadUserRoles } = require('../services/rbac');
const { ALL_PERMISSIONS } = require('../constants/permissions');

describe('services/rbac.js — can(user, action, resource)', () => {
  test('returns false cleanly for missing user or invalid action/resource without querying DB', async () => {
    const roleModel = { find: jest.fn() };

    await expect(can(null, 'read', 'users', { roleModel })).resolves.toBe(false);
    await expect(can(undefined, 'read', 'users', { roleModel })).resolves.toBe(false);
    await expect(can({ userId: 'u1', roleIds: ['r1'] }, 'fly', 'users', { roleModel })).resolves.toBe(false);
    await expect(can({ userId: 'u1', roleIds: ['r1'] }, 'read', 'unknown', { roleModel })).resolves.toBe(false);

    expect(roleModel.find).not.toHaveBeenCalled();
  });

  test('merges permissions across multiple inline roles and supports wildcards', async () => {
    const user = {
      userId: 'u1',
      roles: [
        { name: 'Viewer', permissions: ['users:read', 'projects:read'] },
        { name: 'Billing Ops', permissions: ['billing:*', 'settings:manage'] },
      ],
    };

    await expect(can(user, 'read', 'users')).resolves.toBe(true);
    await expect(can(user, 'create', 'users')).resolves.toBe(false);
    await expect(can(user, 'update', 'billing')).resolves.toBe(true);
    await expect(can(user, 'delete', 'billing')).resolves.toBe(true);
    await expect(can(user, 'update', 'settings')).resolves.toBe(true);
    await expect(can(user, 'create', 'roles')).resolves.toBe(false);
  });

  test('supports direct permissions and rolePermissions on user', async () => {
    await expect(can({ permissions: ['roles:read'] }, 'read', 'roles')).resolves.toBe(true);
    await expect(can({ permissions: ['roles:read'] }, 'delete', 'roles')).resolves.toBe(false);
    await expect(can({ rolePermissions: ['*'] }, 'manage', 'billing')).resolves.toBe(true);
  });

  test('loads roles from req.db.models.Role using Mongoose .lean() chain and isolates per tenant DB', async () => {
    const makeTenantDb = (roleDocs) => {
      const lean = jest.fn().mockResolvedValue(roleDocs);
      const find = jest.fn(() => ({ lean }));
      return {
        models: {
          Role: { find },
        },
        _find: find,
        _lean: lean,
      };
    };

    const tenantADb = makeTenantDb([
      { _id: 'role-1', name: 'Manager', permissions: ['projects:*', 'billing:read'] },
    ]);
    const tenantBDb = makeTenantDb([
      { _id: 'role-1', name: 'Viewer', permissions: ['projects:read'] },
    ]);

    const user = { userId: 'u1', roleIds: ['role-1', 'role-1'] };

    await expect(can(user, 'read', 'billing', tenantADb)).resolves.toBe(true);
    await expect(can(user, 'delete', 'projects', tenantADb)).resolves.toBe(true);
    await expect(can(user, 'read', 'billing', tenantBDb)).resolves.toBe(false);

    // Duplicate roleId values are deduplicated before querying Role.find
    expect(tenantADb._find).toHaveBeenCalledWith({ _id: { $in: ['role-1'] } });
    expect(tenantADb._lean).toHaveBeenCalledTimes(2);
  });

  test('loads user roleIds from User model when verifyAuth only attached { userId, tenantId }', async () => {
    const userFindOne = jest.fn(() => ({
      lean: jest.fn().mockResolvedValue({
        _id: 'u-123',
        tenantId: 't-abc',
        roleIds: ['r-manager', 'r-auditor'],
      }),
    }));

    const roleFind = jest.fn().mockResolvedValue([
      { _id: 'r-manager', name: 'Manager', permissions: ['users:read', 'users:create', 'settings:update'] },
      { _id: 'r-auditor', name: 'Auditor', permissions: ['billing:read'] },
    ]);

    const mockDb = {
      models: {
        User: { findOne: userFindOne },
        Role: { find: roleFind },
      },
    };

    const reqUser = { userId: 'u-123', tenantId: 't-abc', subdomain: 'company-a' };

    await expect(can(reqUser, 'create', 'users', { db: mockDb })).resolves.toBe(true);
    await expect(can(reqUser, 'read', 'billing', { db: mockDb })).resolves.toBe(true);
    await expect(can(reqUser, 'delete', 'users', { db: mockDb })).resolves.toBe(false);

    expect(userFindOne).toHaveBeenCalledWith({ _id: 'u-123', tenantId: 't-abc' });
    expect(roleFind).toHaveBeenCalledWith({ _id: { $in: ['r-manager', 'r-auditor'] } });
  });

  test('evaluates Admin, Manager, and Viewer system roles per docs/rbac-design.md', async () => {
    const admin = { roles: [{ name: 'Admin', permissions: ['*'] }] };
    const manager = {
      roles: [
        {
          name: 'Manager',
          permissions: [
            'users:read',
            'users:create',
            'users:update',
            'roles:read',
            'projects:*',
            'settings:read',
            'settings:update',
            'billing:read',
          ],
        },
      ],
    };
    const viewer = {
      roles: [
        {
          name: 'Viewer',
          permissions: ['users:read', 'roles:read', 'projects:read', 'settings:read'],
        },
      ],
    };

    expect(await getUserPermissions(admin)).toEqual(ALL_PERMISSIONS);
    await expect(can(admin, 'manage', 'billing')).resolves.toBe(true);
    await expect(can(admin, 'delete', 'roles')).resolves.toBe(true);

    await expect(can(manager, 'create', 'users')).resolves.toBe(true);
    await expect(can(manager, 'delete', 'projects')).resolves.toBe(true);
    await expect(can(manager, 'read', 'billing')).resolves.toBe(true);
    await expect(can(manager, 'manage', 'billing')).resolves.toBe(false);
    await expect(can(manager, 'create', 'roles')).resolves.toBe(false);

    await expect(can(viewer, 'read', 'projects')).resolves.toBe(true);
    await expect(can(viewer, 'update', 'settings')).resolves.toBe(false);
    await expect(can(viewer, 'read', 'billing')).resolves.toBe(false);
  });

  test('fails closed when user has empty roleIds or Role model is unavailable', async () => {
    const userModel = { findOne: jest.fn() };

    await expect(can({ userId: 'u1', roleIds: [] }, 'read', 'users', { userModel })).resolves.toBe(false);
    expect(userModel.findOne).not.toHaveBeenCalled();

    // Missing Role model with roleIds should safely return [] / false
    await expect(loadUserRoles({ userId: 'u1', roleIds: ['r1'] }, { db: { models: {} } })).resolves.toEqual([]);
    await expect(can({ userId: 'u1', roleIds: ['r1'] }, 'read', 'users', { db: { models: {} } })).resolves.toBe(false);
  });
});
