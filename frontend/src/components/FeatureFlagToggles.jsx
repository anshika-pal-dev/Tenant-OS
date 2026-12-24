import React, { useEffect, useState } from 'react';
import styled from 'styled-components';

const FALLBACK_FLAGS = [
  { key: 'rbac_ui', description: 'Enable role and user management screens', enabled: true },
  { key: 'billing_v2', description: 'Show metered billing and usage charts', enabled: false },
  { key: 'audit_export', description: 'Allow exporting tenant audit logs', enabled: false },
];

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Row = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  cursor: pointer;
`;

const Meta = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const FlagKey = styled.span`
  font-weight: 600;
  font-family: monospace;
`;

const Desc = styled.span`
  font-size: 0.875rem;
  color: #475569;
`;

const StatusText = styled.p`
  font-size: 0.85rem;
  color: #64748b;
  margin: 0 0 8px;
`;

function getAuthHeaders() {
  const token =
    typeof window !== 'undefined'
      ? window.localStorage?.getItem('tenantos_auth_token') ||
        window.localStorage?.getItem('token') ||
        window.localStorage?.getItem('accessToken')
      : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function FeatureFlagToggles({
  apiBase = '/api',
  initialFlags = FALLBACK_FLAGS,
  onChange,
}) {
  const [flags, setFlags] = useState(initialFlags);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadFlags() {
      try {
        const res = await fetch(`${apiBase}/flags`, {
          headers: { ...getAuthHeaders() },
          credentials: 'include',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (active && Array.isArray(data.flags) && data.flags.length > 0) {
          setFlags(data.flags);
        }
      } catch {
        if (active) setError('Showing default flags (API unavailable).');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadFlags();
    return () => {
      active = false;
    };
  }, [apiBase]);

  const handleToggle = async (targetFlag) => {
    const nextEnabled = !targetFlag.enabled;
    const optimistic = flags.map((item) =>
      item.key === targetFlag.key ? { ...item, enabled: nextEnabled } : item
    );
    setFlags(optimistic);
    if (onChange) onChange(optimistic);

    setSavingKey(targetFlag.key);
    setError('');
    try {
      const res = await fetch(`${apiBase}/flags/${encodeURIComponent(targetFlag.key)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data?.flag) {
        setFlags((prev) =>
          prev.map((item) => (item.key === targetFlag.key ? data.flag : item))
        );
      }
    } catch {
      setFlags(flags);
      setError(`Could not save "${targetFlag.key}".`);
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div>
      {loading && <StatusText>Loading flags...</StatusText>}
      {error && <StatusText>{error}</StatusText>}
      <List>
        {flags.map((flag) => (
          <Row key={flag.key}>
            <Meta>
              <FlagKey>{flag.key}</FlagKey>
              <Desc>{flag.description}</Desc>
            </Meta>
            <input
              type="checkbox"
              checked={Boolean(flag.enabled)}
              disabled={savingKey === flag.key}
              onChange={() => handleToggle(flag)}
              aria-label={`Toggle ${flag.key}`}
            />
          </Row>
        ))}
      </List>
    </div>
  );
}
