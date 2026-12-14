import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  FileLock2,
  KeyRound,
  MailCheck,
  RefreshCw,
  Table2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatusBanner } from '../components/StatusBanner';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  FingerprintBadge,
  type DataTableColumn,
} from '../components/ui';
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

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summaryRes, logsRes] = await Promise.all([
        apiClient.getReportSummary({ scope: 'all' }),
        apiClient.getAuditLogs({ scope: 'all', page: 1, pageSize: 8 }),
      ]);
      setSummary(summaryRes);
      setRecentLogs(logsRes.logs);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const totals = summary?.totals;
  const encryptShare =
    totals && totals.totalOperations > 0
      ? Math.round((totals.encryptions / totals.totalOperations) * 100)
      : 0;
  const decryptShare =
    totals && totals.totalOperations > 0 ? 100 - encryptShare : 0;
  const successRate =
    totals && totals.totalOperations > 0
      ? Math.round((totals.succeeded / totals.totalOperations) * 100)
      : 100;

  // Server returns byDate ordered chronologically (ORDER BY date ASC)
  const chartData = summary?.byDate ?? [];

  const columns: Array<DataTableColumn<AuditLogRecord>> = useMemo(
    () => [
      {
        key: 'operation',
        header: 'Operation',
        sortValue: (r) => r.operation,
        render: (log) => (
          <Badge variant={log.operation === 'encrypt' ? 'cyan' : 'emerald'}>{log.operation}</Badge>
        ),
      },
      {
        key: 'sourceType',
        header: 'Source',
        sortValue: (r) => r.sourceType,
        render: (log) => <Badge variant="slate">{log.sourceType}</Badge>,
      },
      {
        key: 'artifactName',
        header: 'Artifact',
        sortValue: (r) => r.artifactName,
        render: (log) => <span className="mono">{log.artifactName}</span>,
      },
      {
        key: 'fingerprint',
        header: 'Key Fingerprint',
        render: (log) => <FingerprintBadge fingerprint={log.keyFingerprint} />,
      },
      {
        key: 'userEmail',
        header: 'User',
        sortValue: (r) => r.userEmail,
        render: (log) => log.userEmail,
      },
      {
        key: 'status',
        header: 'Status',
        sortValue: (r) => r.status,
        render: (log) => (
          <Badge variant={log.status === 'success' ? 'emerald' : 'rose'}>{log.status}</Badge>
        ),
      },
      {
        key: 'createdAt',
        header: 'Timestamp',
        sortValue: (r) => r.createdAt,
        render: (log) => (
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {formatTimestamp(log.createdAt)}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span className="status-badge">
              <span className="status-pulse-dot" aria-hidden="true" />
              <span>Vault Active</span>
            </span>
            <span className="skill-badge">AES-256-GCM</span>
            <span className="skill-badge">scrypt N=16384</span>
          </div>
          <h1>Welcome back, {user?.displayName}</h1>
          <p>
            Manage end-to-end AES-256-GCM encryption across plain text, vault files, mail, and RDBMS Excel exports.
          </p>
        </div>
        <div className="btn-group">
          <Link to="/text" className="ui-btn ui-btn-primary ui-btn-sm">
            <KeyRound size={14} />
            <span>Encrypt Text</span>
          </Link>
          <Link to="/files" className="ui-btn ui-btn-secondary ui-btn-sm">
            <FileLock2 size={14} />
            <span>Upload File</span>
          </Link>
          <Link to="/mail" className="ui-btn ui-btn-secondary ui-btn-sm">
            <MailCheck size={14} />
            <span>Compose Mail</span>
          </Link>
          <Link to="/rdbms" className="ui-btn ui-btn-secondary ui-btn-sm">
            <Table2 size={14} />
            <span>Export RDBMS</span>
          </Link>
          <Button variant="secondary" size="sm" loading={loading} onClick={() => void loadOverview()}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      <section className="kpi-grid" aria-label="Cryptography overview metrics">
        <div className="kpi-card">
          <span className="kpi-label">Total Operations</span>
          <span className="kpi-value">{totals ? totals.totalOperations : '—'}</span>
          <span className="kpi-meta">
            Volume: {totals ? formatBytes(totals.totalBytesProcessed) : '—'} processed
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Encryptions</span>
          <span className="kpi-value" style={{ color: 'var(--chart-enc)' }}>
            {totals ? totals.encryptions : '—'}
          </span>
          <span className="kpi-meta">{encryptShare}% of total operations</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Decryptions</span>
          <span className="kpi-value" style={{ color: 'var(--chart-dec)' }}>
            {totals ? totals.decryptions : '—'}
          </span>
          <span className="kpi-meta">{decryptShare}% of total operations</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Success Rate</span>
          <span className="kpi-value">{totals ? `${successRate}%` : '—'}</span>
          <span className="kpi-meta">
            {totals ? `${totals.succeeded} succeeded · ${totals.failed} failed` : 'Loading...'}
          </span>
        </div>
      </section>

      <Card>
        <CardHeader
          title={
            <>
              <Activity size={18} style={{ color: 'var(--chart-enc)' }} />
              <span>Encrypt vs Decrypt Activity Over Time</span>
            </>
          }
          subtitle="Daily cryptography operations tracked across text, vault files, mail, and Excel exports."
          actions={
            <Link to="/reports" className="ui-btn ui-btn-secondary ui-btn-sm">
              <span>Full Reports</span>
              <ArrowUpRight size={14} />
            </Link>
          }
        />

        {chartData.length === 0 ? (
          <EmptyState
            icon={<BarChart3 size={20} />}
            title="No time-series activity yet"
            description="Run a text encryption, file vault upload, encrypted mail send, or RDBMS export to populate this chart."
            action={
              <Link to="/text" className="ui-btn ui-btn-primary ui-btn-sm">
                Start in Text Cryptification
              </Link>
            }
          />
        ) : (
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="dashEncGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-enc)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--chart-enc)" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="dashDecGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-dec)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--chart-dec)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  stroke="var(--border-subtle)"
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  stroke="var(--border-subtle)"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 8,
                    color: 'var(--text-primary)',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="encryptions"
                  name="Encryptions"
                  stroke="var(--chart-enc)"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#dashEncGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="decryptions"
                  name="Decryptions"
                  stroke="var(--chart-dec)"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#dashDecGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <section>
        <h2 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700, letterSpacing: '-0.015em' }}>
          Security Modules
        </h2>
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
                <div style={{ fontWeight: 700, fontSize: 15 }}>{mod.title}</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', flex: 1 }}>{mod.desc}</div>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--text-primary)',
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

      <Card>
        <CardHeader
          title="Recent Audit Activity"
          subtitle="Latest encryption and decryption events recorded in SQLite."
          actions={
            <Link to="/reports" className="ui-btn ui-btn-secondary ui-btn-sm">
              <span>View Full Reports</span>
              <ArrowUpRight size={14} />
            </Link>
          }
        />
        <DataTable
          columns={columns}
          rows={recentLogs}
          rowKey={(row) => row.id}
          loading={loading}
          initialSortKey="createdAt"
          initialSortDir="desc"
          emptyState={
            <EmptyState
              icon={<Activity size={20} />}
              title="No audit activity recorded yet"
              description="Perform an encryption or decryption to see live audit telemetry."
            />
          }
        />
      </Card>
    </>
  );
}
