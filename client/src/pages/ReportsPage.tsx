import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight, FileSearch, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../api/client';
import { StatusBanner } from '../components/StatusBanner';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DataTable,
  DateInput,
  EmptyState,
  FingerprintBadge,
  Select,
  type DataTableColumn,
  type SelectOption,
} from '../components/ui';
import type {
  AuditLogRecord,
  AuditOperation,
  AuditPagination,
  AuditScope,
  AuditSourceType,
  AuditStatus,
  ReportSummaryResponse,
} from '../types/api';
import { formatBytes, formatTimestamp, getErrorMessage } from '../utils/format';

const SCOPE_OPTIONS: Array<SelectOption<AuditScope>> = [
  { value: 'all', label: 'All Registered Users' },
  { value: 'mine', label: 'My Activity Only' },
];

const OPERATION_OPTIONS: Array<SelectOption<AuditOperation | ''>> = [
  { value: '', label: 'All Operations' },
  { value: 'encrypt', label: 'Encrypt' },
  { value: 'decrypt', label: 'Decrypt' },
];

const SOURCE_OPTIONS: Array<SelectOption<AuditSourceType | ''>> = [
  { value: '', label: 'All Sources' },
  { value: 'text', label: 'Text' },
  { value: 'file', label: 'File' },
  { value: 'mail', label: 'Mail' },
  { value: 'excel', label: 'Excel' },
];

const STATUS_OPTIONS: Array<SelectOption<AuditStatus | ''>> = [
  { value: '', label: 'All Statuses' },
  { value: 'success', label: 'Success' },
  { value: 'failed', label: 'Failed' },
];

export function ReportsPage() {
  const [scope, setScope] = useState<AuditScope>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [operationFilter, setOperationFilter] = useState<AuditOperation | ''>('');
  const [sourceTypeFilter, setSourceTypeFilter] = useState<AuditSourceType | ''>('');
  const [statusFilter, setStatusFilter] = useState<AuditStatus | ''>('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [summary, setSummary] = useState<ReportSummaryResponse | null>(null);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [pagination, setPagination] = useState<AuditPagination>({
    page: 1,
    pageSize,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summaryRes, logsRes] = await Promise.all([
        apiClient.getReportSummary({
          from: fromDate || undefined,
          to: toDate || undefined,
          scope,
        }),
        apiClient.getAuditLogs({
          operation: operationFilter || undefined,
          sourceType: sourceTypeFilter || undefined,
          status: statusFilter || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          scope,
          page,
          pageSize,
        }),
      ]);
      setSummary(summaryRes);
      setLogs(logsRes.logs);
      setPagination(logsRes.pagination);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load reports and audit logs.'));
    } finally {
      setLoading(false);
    }
  }, [fromDate, operationFilter, page, pageSize, scope, sourceTypeFilter, statusFilter, toDate]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const resetFilters = () => {
    setOperationFilter('');
    setSourceTypeFilter('');
    setStatusFilter('');
    setFromDate('');
    setToDate('');
    setScope('all');
    setPage(1);
  };

  const totals = summary?.totals;
  const maxSourceTotal = Math.max(...(summary?.bySourceType.map((s) => s.total) ?? [1]), 1);

  const logColumns: Array<DataTableColumn<AuditLogRecord>> = useMemo(
    () => [
      {
        key: 'operation',
        header: 'Operation',
        sortValue: (l) => l.operation,
        render: (log) => (
          <Badge variant={log.operation === 'encrypt' ? 'cyan' : 'emerald'}>{log.operation}</Badge>
        ),
      },
      {
        key: 'sourceType',
        header: 'Source',
        sortValue: (l) => l.sourceType,
        render: (log) => <Badge variant="slate">{log.sourceType}</Badge>,
      },
      {
        key: 'artifactName',
        header: 'Artifact / Filename',
        sortValue: (l) => l.artifactName,
        render: (log) => (
          <div>
            <div className="mono" style={{ fontWeight: 500 }}>
              {log.artifactName}
            </div>
            {log.errorMessage && (
              <div style={{ fontSize: 11, color: 'var(--badge-rose-fg)', marginTop: 2 }}>
                {log.errorMessage}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'sizeBytes',
        header: 'Size',
        sortValue: (l) => l.sizeBytes,
        render: (log) => (
          <span className="mono" style={{ fontSize: 12 }}>
            {formatBytes(log.sizeBytes)}
          </span>
        ),
      },
      {
        key: 'algorithm',
        header: 'Algorithm',
        render: (log) => (
          <span className="mono" style={{ fontSize: 12 }}>
            {log.algorithm}
          </span>
        ),
      },
      {
        key: 'keyFingerprint',
        header: 'Key Fingerprint',
        render: (log) => <FingerprintBadge fingerprint={log.keyFingerprint} />,
      },
      {
        key: 'userEmail',
        header: 'User',
        sortValue: (l) => l.userEmail,
        render: (log) => log.userEmail,
      },
      {
        key: 'status',
        header: 'Status',
        sortValue: (l) => l.status,
        render: (log) => (
          <Badge variant={log.status === 'success' ? 'emerald' : 'rose'}>{log.status}</Badge>
        ),
      },
      {
        key: 'createdAt',
        header: 'Timestamp',
        sortValue: (l) => l.createdAt,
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
          <h1>Encryption Reports &amp; Audit Logs</h1>
          <p>
            Track total encryptions and decryptions across text, vault files, encrypted mail, and RDBMS Excel exports with full audit trail filtering.
          </p>
        </div>

        <div className="btn-group">
          <Button variant="secondary" onClick={resetFilters}>
            Clear Filters
          </Button>
          <Button variant="primary" loading={loading} onClick={() => void loadReports()}>
            <RefreshCw size={15} />
            <span>{loading ? 'Loading...' : 'Refresh Reports'}</span>
          </Button>
        </div>
      </div>

      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      <Card compact>
        <div className="form-row">
          <Select
            id="report-scope"
            label="Scope"
            value={scope}
            options={SCOPE_OPTIONS}
            onChange={(val) => {
              setScope(val);
              setPage(1);
            }}
          />

          <DateInput
            id="report-from"
            label="From Date"
            value={fromDate}
            onChange={(val) => {
              setFromDate(val);
              setPage(1);
            }}
          />

          <DateInput
            id="report-to"
            label="To Date"
            value={toDate}
            onChange={(val) => {
              setToDate(val);
              setPage(1);
            }}
          />
        </div>
      </Card>

      <section className="kpi-grid" aria-label="Report totals">
        <div className="kpi-card">
          <span className="kpi-label">Total Operations</span>
          <span className="kpi-value">{totals ? totals.totalOperations : '—'}</span>
          <span className="kpi-meta">Combined encrypt + decrypt</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Encryptions</span>
          <span className="kpi-value" style={{ color: 'var(--chart-enc)' }}>
            {totals ? totals.encryptions : '—'}
          </span>
          <span className="kpi-meta">Protected artifacts</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Decryptions</span>
          <span className="kpi-value" style={{ color: 'var(--chart-dec)' }}>
            {totals ? totals.decryptions : '—'}
          </span>
          <span className="kpi-meta">Restored payloads &amp; files</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Succeeded / Failed</span>
          <span className="kpi-value">
            {totals ? `${totals.succeeded} / ${totals.failed}` : '—'}
          </span>
          <span className="kpi-meta">Includes wrong-passphrase attempts</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Volume Processed</span>
          <span className="kpi-value" style={{ fontSize: 22 }}>
            {totals ? formatBytes(totals.totalBytesProcessed) : '—'}
          </span>
          <span className="kpi-meta">Cumulative payload &amp; file size</span>
        </div>
      </section>

      <div className="grid-2">
        <Card>
          <CardHeader
            title={
              <>
                <BarChart3 size={18} style={{ color: 'var(--accent-cyan)' }} />
                <span>Breakdown by Source Type</span>
              </>
            }
          />

          {!summary || summary.bySourceType.length === 0 ? (
            <EmptyState
              icon={<BarChart3 size={20} />}
              title="No source breakdown in range"
              description="Adjust your date range or perform a cryptographic operation."
            />
          ) : (
            <div className="form-stack">
              <div style={{ width: '100%', height: 180 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.bySourceType} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="sourceType" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        borderRadius: 8,
                        color: 'var(--text-primary)',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="encryptions" name="Encryptions" fill="var(--chart-enc)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="decryptions" name="Decryptions" fill="var(--chart-dec)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {summary.bySourceType.map((item) => {
                const encWidth = Math.round((item.encryptions / maxSourceTotal) * 100);
                const decWidth = Math.round((item.decryptions / maxSourceTotal) * 100);
                return (
                  <div key={item.sourceType} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Badge variant="slate">{item.sourceType}</Badge>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {item.encryptions} enc / {item.decryptions} dec ({item.total} total)
                      </span>
                    </div>
                    <div className="bar-track" style={{ display: 'flex' }}>
                      <div className="bar-fill-enc" style={{ width: `${encWidth}%` }} />
                      <div className="bar-fill-dec" style={{ width: `${decWidth}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Breakdown by Date &amp; User" />
          <div className="grid-2" style={{ gap: 14 }}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Enc</th>
                    <th>Dec</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {!summary || summary.byDate.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                        No dates recorded.
                      </td>
                    </tr>
                  ) : (
                    summary.byDate.slice(0, 8).map((row) => (
                      <tr key={row.date}>
                        <td className="mono" style={{ fontSize: 12 }}>
                          {row.date}
                        </td>
                        <td className="mono">{row.encryptions}</td>
                        <td className="mono">{row.decryptions}</td>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {row.total}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Enc</th>
                    <th>Dec</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {!summary || summary.byUser.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                        No users recorded.
                      </td>
                    </tr>
                  ) : (
                    summary.byUser.slice(0, 8).map((row) => (
                      <tr key={row.userId}>
                        <td style={{ fontSize: 12 }}>{row.userEmail}</td>
                        <td className="mono">{row.encryptions}</td>
                        <td className="mono">{row.decryptions}</td>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {row.total}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Detailed Audit Log"
          subtitle="Immutable trail of encrypted/decrypted artifacts, sizes, key fingerprints, and status."
          actions={
            <>
              <Select
                ariaLabel="Filter by operation"
                value={operationFilter}
                options={OPERATION_OPTIONS}
                onChange={(val) => {
                  setOperationFilter(val);
                  setPage(1);
                }}
                style={{ minWidth: 155 }}
              />
              <Select
                ariaLabel="Filter by source type"
                value={sourceTypeFilter}
                options={SOURCE_OPTIONS}
                onChange={(val) => {
                  setSourceTypeFilter(val);
                  setPage(1);
                }}
                style={{ minWidth: 145 }}
              />
              <Select
                ariaLabel="Filter by status"
                value={statusFilter}
                options={STATUS_OPTIONS}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                style={{ minWidth: 145 }}
              />
            </>
          }
        />

        <DataTable
          columns={logColumns}
          rows={logs}
          rowKey={(log) => log.id}
          loading={loading}
          initialSortKey="createdAt"
          initialSortDir="desc"
          emptyState={
            <EmptyState
              icon={<FileSearch size={20} />}
              title="No matching audit log entries"
              description="Try clearing your filters or perform a cryptography action in one of the modules."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Reset All Filters
                </Button>
              }
            />
          }
        />

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginTop: 14,
          }}
        >
          <span className="field-hint mono">
            Showing page {pagination.page} of {Math.max(pagination.totalPages, 1)} ({pagination.total} entries)
          </span>
          <div className="btn-group">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      </Card>
    </>
  );
}
