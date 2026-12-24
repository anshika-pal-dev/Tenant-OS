import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import UsageChart from '../components/UsageChart';
import api from '../services/api';

export default function BillingPage() {
  const [usageData, setUsageData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadUsage() {
      try {
        setLoading(true);
        setError(null);
        const res = await api.get('/api/billing/usage');
        const payload = res?.data;
        const rows = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.daily)
          ? payload.daily
          : [];

        if (active) {
          setUsageData(
            rows.map((item) => ({
              date: item.date || item.day || '',
              requests: Number(item.requests ?? item.count ?? 0),
            }))
          );
        }
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.message || 'Using sample usage data (usage API unavailable).');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadUsage();
    return () => {
      active = false;
    };
  }, []);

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
          <p style={{ margin: '0.25rem 0' }}>Plan: Metered Starter</p>
          <p style={{ margin: '0.25rem 0', color: '#666' }}>Status: Active</p>
        </section>

        <section
          aria-label="API Usage Chart"
          style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '1.25rem', marginBottom: '1.25rem' }}
        >
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginTop: 0 }}>API Usage (Last 7 Days)</h2>
          {loading ? (
            <p style={{ color: '#666' }}>Loading usage data...</p>
          ) : (
            <>
              {error && (
                <p style={{ color: '#b45309', fontSize: '0.875rem', marginTop: 0 }}>{error}</p>
              )}
              <UsageChart data={usageData} />
            </>
          )}
        </section>

        <section
          aria-label="Invoices"
          style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '1.25rem' }}
        >
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginTop: 0 }}>Invoices</h2>
          <p style={{ margin: 0, color: '#666' }}>Invoices will appear here once synced via Stripe webhooks.</p>
        </section>
      </main>
    </AppShell>
  );
}
