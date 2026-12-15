import { Link } from 'react-router-dom';
import styled from 'styled-components';
import AppShell from '../components/AppShell';
import Icon from '../components/Icons';

const NotFoundCard = styled.section`
  max-width: 620px;
  padding: clamp(28px, 6vw, 52px);
  border: 1px solid #e7ece8;
  border-radius: 18px;
  background: #ffffff;
  h1 {
    margin: 0 0 12px;
    color: #26382e;
    font: 800 clamp(28px, 4vw, 40px) / 1.1 Manrope, sans-serif;
    letter-spacing: -0.04em;
  }
  p {
    margin: 0 0 24px;
    color: #6b7870;
    font-size: 14px;
    line-height: 1.6;
  }
`;

export default function NotFoundPage() {
  return (
    <AppShell>
      <NotFoundCard>
        <p className="eyebrow">404 — PAGE NOT FOUND</p>
        <h1>This page doesn&apos;t exist.</h1>
        <p>Check the URL or return to your tenant workspace home page.</p>
        <Link className="button button-primary" to="/">
          Back to workspace <Icon name="arrow" size={16} />
        </Link>
      </NotFoundCard>
    </AppShell>
  );
}
