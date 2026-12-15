import AppShell from '../components/AppShell';
import BrandingSettings from '../components/BrandingSettings';

export default function BrandingSettingsPage() {
  return (
    <AppShell>
      <main aria-label="Branding Settings Page">
        <BrandingSettings />
      </main>
    </AppShell>
  );
}
