import React, { useState } from 'react';
import styled from 'styled-components';

const INITIAL_FLAGS = [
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

export default function FeatureFlagToggles({ initialFlags = INITIAL_FLAGS, onChange }) {
  const [flags, setFlags] = useState(initialFlags);

  const handleToggle = (key) => {
    setFlags((prev) => {
      const next = prev.map((item) =>
        item.key === key ? { ...item, enabled: !item.enabled } : item
      );
      if (onChange) onChange(next);
      return next;
    });
  };

  return (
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
            onChange={() => handleToggle(flag.key)}
            aria-label={`Toggle ${flag.key}`}
          />
        </Row>
      ))}
    </List>
  );
}
