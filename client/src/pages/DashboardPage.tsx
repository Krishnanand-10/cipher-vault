import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BarChart3,
  FileLock2,
  KeyRound,
  MailCheck,
  RefreshCw,
  Table2,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatusBanner } from '../components/StatusBanner';
import type { AuditLogRecord, ReportSummaryResponse } from '../types/api';
import { formatBytes, formatTimestamp, getErrorMessage } from '../utils/format';

const QUICK_MODULES = [
  {
    to: '/text',
    title: 'Text Cryptification',
    desc: 'Encrypt plain text into CV1 AES-256-GCM envelopes and decrypt payloads with key fingerprint verification.',
    tag: 'CV1 Envelope',
    icon: KeyRound,
  },
  {
    to: '/files',
    title: 'Encrypted File Vault',
    desc: 'Upload files to encrypt into CVF1 binary artifacts, download .enc blobs, or decrypt stored and uploaded files.',
    tag: 'CVF1 Binary',
    icon: FileLock2,
  },
  {
    to: '/mail',
    title: 'Encrypted Mail',
    desc: 'Compose mail through the mandatory encryption converter with local Outbox/Inbox, recipient decrypt, and optional SMTP.',
    tag: 'Auto-Encrypt',
    icon: MailCheck,
  },
  {
    to: '/rdbms',
    title: 'RDBMS to Excel Crypto',
    desc: 'Preview seeded SQLite tables, export them to .xlsx workbooks, encrypt at rest, and decrypt back to .xlsx.',
    tag: '.xlsx + CVF1',
    icon: Table2,
  },
  {
    to: '/reports',
    title: 'Reports & Audit Trail',
    desc: 'Inspect encryption/decryption totals, breakdowns by source type, date, and user, plus filterable audit logs.',
    tag: 'Audit Telemetry',
    icon: BarChart3,
  },
];

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<ReportSummaryResponse | null>(null);
  const [recentLogs, setRecentLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const [summaryRes, logsRes] = await Promise.all([
        apiClient.getReportSummary({ scope: 'all' }),
        apiClient.getAuditLogs({ scope: 'all', page: 1, pageSize: 6 }),
      ]);
      setSummary(summaryRes);
      setRecentLogs(logsRes.logs);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard overview.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const totals = summary?.totals;

  return (
    <>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span className="status-badge">
              <span className="status-pulse-dot" aria-hidden="true" />
              <span>Vault Active</span>
            </span>
            <span className="skill-badge">AES-256-GCM</span>
            <span className="skill-badge">scrypt N=16384</span>
          </div>
          <h1>Welcome back, {user?.displayName}</h1>
          <p>
            Manage end-to-end authenticated encryption across plain text, vault files, encrypted mail, and RDBMS Excel exports from one obsidian workspace.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadOverview} disabled={loading}>
          <RefreshCw size={15} />
          <span>{loading ? 'Refreshing...' : 'Refresh Stats'}</span>
        </button>
      </div>

      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      <section className="kpi-grid" aria-label="Cryptography overview metrics">
        <div className="kpi-card">
          <span className="kpi-label">Total Operations</span>
          <span className="kpi-value">{totals ? totals.totalOperations : '—'}</span>
          <span className="kpi-meta">All audited encrypt &amp; decrypt events</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Encryptions</span>
          <span className="kpi-value" style={{ color: '#ffffff' }}>
            {totals ? totals.encryptions : '—'}
          </span>
          <span className="kpi-meta">Text, files, mail &amp; Excel</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Decryptions</span>
          <span className="kpi-value" style={{ color: 'var(--accent-emerald)' }}>
            {totals ? totals.decryptions : '—'}
          </span>
          <span className="kpi-meta">Restored &amp; verified artifacts</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Success / Failed</span>
          <span className="kpi-value">
            {totals ? `${totals.succeeded} / ${totals.failed}` : '—'}
          </span>
          <span className="kpi-meta">
            Volume: {totals ? formatBytes(totals.totalBytesProcessed) : '—'}
          </span>
        </div>
      </section>

      <section>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em' }}>
            Security Modules
          </h2>
          <span className="field-hint mono">{QUICK_MODULES.length} modules ready</span>
        </div>
        <div className="grid-3">
          {QUICK_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link key={mod.to} to={mod.to} className="feature-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div className="feature-icon">
                    <Icon size={19} />
                  </div>
                  <span className="skill-badge">{mod.tag}</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 15, color: '#ffffff' }}>{mod.title}</div>
                <div style={{ fontSize: 13, color: 'var(--muted-foreground)', flex: 1 }}>{mod.desc}</div>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#ffffff',
                    marginTop: 4,
                  }}
                >
                  <span>Open module</span>
                  <ArrowUpRight size={14} />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Audit Activity</h2>
            <p className="card-subtitle">Latest encryption and decryption events recorded in SQLite.</p>
          </div>
          <Link to="/reports" className="btn btn-secondary btn-sm">
            <span>View Full Reports</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Operation</th>
                <th>Source</th>
                <th>Artifact</th>
                <th>User</th>
                <th>Status</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {recentLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state">
                    {loading ? 'Loading recent events...' : 'No audit events recorded yet.'}
                  </td>
                </tr>
              ) : (
                recentLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <span className={`badge ${log.operation === 'encrypt' ? 'badge-cyan' : 'badge-emerald'}`}>
                        {log.operation}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-slate">{log.sourceType}</span>
                    </td>
                    <td className="mono">{log.artifactName}</td>
                    <td>{log.userEmail}</td>
                    <td>
                      <span className={`badge ${log.status === 'success' ? 'badge-emerald' : 'badge-rose'}`}>
                        {log.status}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                      {formatTimestamp(log.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
