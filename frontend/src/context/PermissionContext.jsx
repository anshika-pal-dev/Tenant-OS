import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../services/api';

const PermissionContext = createContext({
  permissions: [],
  featureFlags: {},
  loading: true,
  error: null,
  can: () => false,
  hasFlag: () => false,
  refreshPermissions: async () => {},
});

export function PermissionProvider({ children }) {
  const [permissions, setPermissions] = useState([]);
  const [featureFlags, setFeatureFlags] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchPermissions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/api/me/permissions');
      const data = res?.data || {};
      setPermissions(Array.isArray(data.permissions) ? data.permissions : []);
      setFeatureFlags(data.featureFlags && typeof data.featureFlags === 'object' ? data.featureFlags : {});
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load permissions');
      setPermissions([]);
      setFeatureFlags({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  const can = useCallback(
    (permission) => {
      if (!permission) return false;
      if (permissions.includes('*') || permissions.includes(permission)) return true;
      const [resource] = permission.split(':');
      return Boolean(resource && permissions.includes(`${resource}:*`));
    },
    [permissions]
  );

  const hasFlag = useCallback(
    (flagKey) => Boolean(featureFlags[flagKey]),
    [featureFlags]
  );

  return (
    <PermissionContext.Provider
      value={{
        permissions,
        featureFlags,
        loading,
        error,
        can,
        hasFlag,
        refreshPermissions: fetchPermissions,
      }}
    >
      {children}
    </PermissionContext.Provider>
  );
}

export function usePermissions() {
  return useContext(PermissionContext);
}

export function useCan(permission) {
  const { can } = usePermissions();
  return can(permission);
}
