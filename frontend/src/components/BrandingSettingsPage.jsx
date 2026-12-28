import React from 'react';
import AppShell from './AppShell';
import BrandingSettings from './BrandingSettings';

export default function BrandingSettingsPage() {
  return (
    <AppShell>
      <main aria-label="Branding Settings Page">
        <BrandingSettings />
      </main>
    </AppShell>
  );
}
