import styled from 'styled-components';

export const SettingsWrapper = styled.section`
  max-width: 780px;
  margin: 24px auto;
  padding: ${({ theme }) => theme.spacing.lg};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme }) => theme.colors.text};
`;

export const SettingsHeader = styled.div`
  margin-bottom: ${({ theme }) => theme.spacing.lg};

  h2 {
    margin: 0 0 6px;
    font-size: 1.35rem;
    color: ${({ theme }) => theme.colors.secondary};
  }

  p {
    margin: 0;
    font-size: 0.9rem;
    color: ${({ theme }) => theme.colors.mutedText};
  }
`;

export const SettingsGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 260px;
  gap: ${({ theme }) => theme.spacing.lg};

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
`;

export const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;

  label {
    font-size: 0.875rem;
    font-weight: 600;
  }

  input[type='text'],
  input[type='url'] {
    padding: 9px 12px;
    border-radius: ${({ theme }) => theme.radii.sm};
    border: 1px solid ${({ theme }) => theme.colors.border};
    font-size: 0.92rem;
    background-color: ${({ theme }) => theme.colors.surface};
    color: ${({ theme }) => theme.colors.text};
  }
`;

export const ColorRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;

  input[type='color'] {
    width: 44px;
    height: 38px;
    padding: 2px;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: ${({ theme }) => theme.radii.sm};
    background: transparent;
    cursor: pointer;
  }

  input[type='text'] {
    flex: 1;
  }
`;

export const SaveButton = styled.button`
  padding: 10px 18px;
  border: none;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.buttonText};
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

export const PreviewBox = styled.div`
  padding: 16px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.background};
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

export const StatusBanner = styled.div`
  padding: 10px 12px;
  margin-bottom: 14px;
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: 0.875rem;
  background-color: ${({ $error, theme }) => ($error ? theme.colors.errorBg : '#ECFDF5')};
  color: ${({ $error, theme }) => ($error ? theme.colors.errorText : '#065F46')};
`;
