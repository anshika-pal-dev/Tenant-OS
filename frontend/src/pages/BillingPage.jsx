import AppShell from '../components/AppShell';

export default function BillingPage() {
  return (
    <AppShell>
      <main aria-label="Billing Page" style={{ maxWidth: '960px', margin: '0 auto', padding: '1.5rem' }}>
        <header style={{ marginBottom: '1.5rem' }}>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>Billing & Usage</h1>
          <p style={{ color: '#555', marginTop: '0.25rem' }}>
            Manage your tenant subscription, API usage, and invoices.
          </p>
        </header>

        <section
          aria-label="Current Plan"
          style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '1.25rem', marginBottom: '1.25rem' }}
        >
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginTop: 0 }}>Current Plan</h2>
          <p style={{ margin: '0.25rem 0' }}>Plan: Metered Starter (Placeholder)</p>
          <p style={{ margin: '0.25rem 0', color: '#666' }}>Status: Active</p>
        </section>

        <section
          aria-label="API Usage Chart"
          style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '1.25rem', marginBottom: '1.25rem' }}
        >
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginTop: 0 }}>API Usage (Last 7 Days)</h2>
          <div style={{ padding: '2rem', textAlign: 'center', background: '#f8f9fa', borderRadius: '6px' }}>
            Usage chart placeholder — connects to GET /api/billing/usage on Day 24.
          </div>
        </section>

        <section
          aria-label="Invoices"
          style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '1.25rem' }}
        >
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginTop: 0 }}>Invoices</h2>
          <p style={{ margin: 0, color: '#666' }}>Invoices placeholder — synced via Stripe webhooks.</p>
        </section>
      </main>
    </AppShell>
  );
}
