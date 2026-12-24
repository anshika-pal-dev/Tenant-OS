import AppShell from '../components/AppShell';
import BrandingSettings from '../components/BrandingSettings';
import FeatureFlagToggles from '../components/FeatureFlagToggles';

export default function BrandingSettingsPage() {
  return (
    <AppShell>
      <main aria-label="Branding Settings Page">
        <BrandingSettings />
        <section aria-label="Feature Flags" style={{ marginTop: '2rem', maxWidth: '720px' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.75rem' }}>
            Feature Flags
          </h2>
          <FeatureFlagToggles />
        </section>
      </main>
    </AppShell>
  );
}
