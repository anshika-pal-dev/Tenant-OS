const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const {
  expandPermissions,
  formatPermission,
  hasPermission,
} = require('../constants/permissions');

/**
 * Resolves an optional model file relative to this module when present on disk.
 *
 * @param {string} relativePath
 * @returns {import('mongoose').Model|null}
 */
function tryOptionalModel(relativePath) {
  const fullPath = path.resolve(__dirname, relativePath);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  // eslint-disable-next-line global-require, import/no-dynamic-require
  return require(fullPath);
}

/**
 * Normalizes either a Mongoose Connection (`req.db`) or an explicit options bag
 * into a structured options object.
 *
 * @param {import('mongoose').Connection|object|undefined} dbOrOptions
 * @returns {{ db?: object, roleModel?: object, userModel?: object, loadRoles?: Function }}
 */
function normalizeOptions(dbOrOptions) {
  if (!dbOrOptions || typeof dbOrOptions !== 'object') {
    return {};
  }
  if (
    dbOrOptions.db ||
    dbOrOptions.roleModel ||
    dbOrOptions.userModel ||
    dbOrOptions.loadRoles
  ) {
    return dbOrOptions;
  }
  if (dbOrOptions.models || typeof dbOrOptions.model === 'function') {
    return { db: dbOrOptions };
  }
  return dbOrOptions;
}

/**
 * Resolves a named Mongoose model from an explicit override, tenant connection (`req.db`),
 * global Mongoose registry, or optional file path.
 *
 * @param {string} modelName
 * @param {string} optionalFilePath
 * @param {object} options
 * @returns {object|null}
 */
function resolveModel(modelName, optionalFilePath, options = {}) {
  const overrideKey = `${modelName.toLowerCase()}Model`;
  if (options[overrideKey]) {
    return options[overrideKey];
  }

  const db = options.db;
  if (db?.models?.[modelName]) {
    return db.models[modelName];
  }
  if (typeof db?.model === 'function' && db?.modelNames?.().includes(modelName)) {
    return db.model(modelName);
  }
  if (mongoose.models?.[modelName]) {
    return mongoose.models[modelName];
  }
  return tryOptionalModel(optionalFilePath);
}

/**
 * Executes a Mongoose-style query (supporting optional `.lean()`) or awaits a Promise directly.
 *
 * @param {Promise<any>|object|null|undefined} queryOrPromise
 * @returns {Promise<any>}
 */
async function resolveQuery(queryOrPromise) {
  if (!queryOrPromise) {
    return null;
  }
  if (typeof queryOrPromise.lean === 'function') {
    return queryOrPromise.lean();
  }
  return queryOrPromise;
}

/**
 * Extracts a usable identifier string from a user object.
 *
 * @param {object} user
 * @returns {any}
 */
function extractUserId(user) {
  return user.userId ?? user._id ?? user.id ?? null;
}

/**
 * Deduplicates non-empty role ID values while preserving Mongoose ObjectIds or strings.
 *
 * @param {Iterable<any>} rawIds
 * @returns {any[]}
 */
function deduplicateIds(rawIds) {
  const seen = new Set();
  const unique = [];

  for (const id of rawIds) {
    if (id === null || id === undefined || id === '') {
      continue;
    }
    const key = String(id).trim();
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(id);
  }

  return unique;
}

/**
 * Checks whether a Mongoose-like model exposes `methodName` and is backed by an active
 * connection (or is a plain/Jest mock object) so disconnected Mongoose models never buffer.
 *
 * @param {object|null|undefined} model
 * @param {string} methodName
 * @returns {boolean}
 */
function isQueryableModel(model, methodName) {
  if (!model || typeof model[methodName] !== 'function') {
    return false;
  }
  if (model.db && typeof model.db.readyState === 'number' && model.db.readyState !== 1) {
    return Boolean(model[methodName]._isMockFunction || typeof model[methodName].mock === 'object');
  }
  return true;
}

/**
 * Fetches `roleIds` from the User model when `verifyAuth` attached only identity claims
 * without role assignments.
 *
 * @param {object} user
 * @param {object} options
 * @returns {Promise<any[]>}
 */
async function fetchUserRoleIdsFromDb(user, options) {
  const userId = extractUserId(user);
  if (!userId) {
    return [];
  }

  const UserModel = resolveModel('User', '../models/User.js', options);
  if (!UserModel) {
    return [];
  }

  const filter = user.tenantId
    ? { _id: userId, tenantId: user.tenantId }
    : { _id: userId };

  let userDoc = null;
  if (isQueryableModel(UserModel, 'findOne')) {
    userDoc = await resolveQuery(UserModel.findOne(filter));
  } else if (isQueryableModel(UserModel, 'findById')) {
    userDoc = await resolveQuery(UserModel.findById(userId));
  }

  return Array.isArray(userDoc?.roleIds) ? userDoc.roleIds : [];
}

/**
 * Loads the Role documents assigned to a user by combining inline role objects
 * with database lookups for any `roleIds`.
 *
 * @param {object} user
 * @param {import('mongoose').Connection|object} [dbOrOptions]
 * @returns {Promise<object[]>}
 */
async function loadUserRoles(user, dbOrOptions) {
  if (!user || typeof user !== 'object') {
    return [];
  }

  const options = normalizeOptions(dbOrOptions);
  const inlineRoles = [];
  const pendingRoleIds = [];

  if (Array.isArray(user.roles)) {
    for (const entry of user.roles) {
      if (entry && typeof entry === 'object' && Array.isArray(entry.permissions)) {
        inlineRoles.push(entry);
      } else if (entry !== null && entry !== undefined && entry !== '') {
        pendingRoleIds.push(entry?._id ?? entry);
      }
    }
  }

  if (Array.isArray(user.roleIds)) {
    for (const id of user.roleIds) {
      if (id && typeof id === 'object' && Array.isArray(id.permissions)) {
        inlineRoles.push(id);
      } else {
        pendingRoleIds.push(id);
      }
    }
  } else if (
    !Array.isArray(user.roles) &&
    !Array.isArray(user.permissions) &&
    !Array.isArray(user.rolePermissions)
  ) {
    const dbRoleIds = await fetchUserRoleIdsFromDb(user, options);
    pendingRoleIds.push(...dbRoleIds);
  }

  const uniqueIds = deduplicateIds(pendingRoleIds);
  if (uniqueIds.length === 0) {
    return inlineRoles;
  }

  let loadedRoles = [];
  if (typeof options.loadRoles === 'function') {
    loadedRoles = (await options.loadRoles(uniqueIds, user, options)) || [];
  } else {
    const RoleModel = resolveModel('Role', '../models/Role.js', options);
    if (isQueryableModel(RoleModel, 'find')) {
      loadedRoles = (await resolveQuery(RoleModel.find({ _id: { $in: uniqueIds } }))) || [];
    }
  }

  return [...inlineRoles, ...(Array.isArray(loadedRoles) ? loadedRoles : [])];
}

/**
 * Resolves, merges, and wildcard-expands all effective permissions for a user.
 *
 * @param {object|null|undefined} user
 * @param {import('mongoose').Connection|object} [dbOrOptions]
 * @returns {Promise<string[]>}
 */
async function getUserPermissions(user, dbOrOptions) {
  if (!user || typeof user !== 'object') {
    return [];
  }

  const rawTokens = [];
  if (Array.isArray(user.permissions)) {
    rawTokens.push(...user.permissions);
  }
  if (Array.isArray(user.rolePermissions)) {
    rawTokens.push(...user.rolePermissions);
  }

  const roles = await loadUserRoles(user, dbOrOptions);
  for (const role of roles) {
    if (Array.isArray(role?.permissions)) {
      rawTokens.push(...role.permissions);
    }
  }

  return expandPermissions(rawTokens);
}

/**
 * Checks whether a user has permission to perform `action` on `resource`
 * across all assigned tenant roles and wildcard rules.
 *
 * @param {object|null|undefined} user
 * @param {string} action
 * @param {string} resource
 * @param {import('mongoose').Connection|object} [dbOrOptions]
 * @returns {Promise<boolean>}
 */
async function can(user, action, resource, dbOrOptions) {
  if (!user || typeof user !== 'object') {
    return false;
  }

  if (!formatPermission(resource, action)) {
    return false;
  }

  const effectivePermissions = await getUserPermissions(user, dbOrOptions);
  return hasPermission(effectivePermissions, action, resource);
}

module.exports = {
  can,
  getUserPermissions,
  loadUserRoles,
  normalizeOptions,
};
