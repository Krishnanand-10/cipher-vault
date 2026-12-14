import { useCallback, useEffect, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { apiClient } from '../api/client';
import { StatusBanner } from '../components/StatusBanner';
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
          <button type="button" className="btn btn-secondary" onClick={resetFilters}>
            Clear Filters
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void loadReports()} disabled={loading}>
            <RefreshCw size={15} />
            <span>{loading ? 'Loading...' : 'Refresh Reports'}</span>
          </button>
        </div>
      </div>

      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      {/* Global Scope & Date Range Controls */}
      <section className="card" style={{ padding: 16 }}>
        <div className="form-row">
          <div className="field">
            <label className="field-label" htmlFor="report-scope">
              Scope
            </label>
            <select
              id="report-scope"
              className="select"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value as AuditScope);
                setPage(1);
              }}
            >
              <option value="all">All Registered Users</option>
              <option value="mine">My Activity Only</option>
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="report-from">
              From Date
            </label>
            <input
              id="report-from"
              type="date"
              className="input mono"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="report-to">
              To Date
            </label>
            <input
              id="report-to"
              type="date"
              className="input mono"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </section>

      {/* Summary KPIs */}
      <section className="kpi-grid" aria-label="Report totals">
        <div className="kpi-card">
          <span className="kpi-label">Total Operations</span>
          <span className="kpi-value">{totals ? totals.totalOperations : '—'}</span>
          <span className="kpi-meta">Combined encrypt + decrypt</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Encryptions</span>
          <span className="kpi-value" style={{ color: 'var(--accent-cyan-hover)' }}>
            {totals ? totals.encryptions : '—'}
          </span>
          <span className="kpi-meta">Protected artifacts</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Decryptions</span>
          <span className="kpi-value" style={{ color: 'var(--accent-emerald)' }}>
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

      {/* Breakdowns */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <BarChart3 size={18} style={{ color: 'var(--accent-cyan-hover)' }} />
              <span>Breakdown by Source Type</span>
            </h2>
          </div>
          <div className="form-stack">
            {!summary || summary.bySourceType.length === 0 ? (
              <div className="empty-state">No source breakdown data in range.</div>
            ) : (
              summary.bySourceType.map((item) => {
                const encWidth = Math.round((item.encryptions / maxSourceTotal) * 100);
                const decWidth = Math.round((item.decryptions / maxSourceTotal) * 100);
                return (
                  <div key={item.sourceType} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="badge badge-slate">{item.sourceType}</span>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {item.encryptions} enc / {item.decryptions} dec ({item.total} total)
                      </span>
                    </div>
                    <div className="bar-track" style={{ display: 'flex' }}>
                      <div className="bar-fill-enc" style={{ width: `${encWidth}%` }} title={`Encryptions: ${item.encryptions}`} />
                      <div className="bar-fill-dec" style={{ width: `${decWidth}%` }} title={`Decryptions: ${item.decryptions}`} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Breakdown by Date &amp; User</h2>
          </div>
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
                      <td colSpan={4} className="empty-state">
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
                      <td colSpan={4} className="empty-state">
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
        </section>
      </div>

      {/* Audit Logs Table */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Detailed Audit Log</h2>
            <p className="card-subtitle">
              Immutable trail of encrypted/decrypted artifacts, sizes, key fingerprints, and status.
            </p>
          </div>
          <div className="btn-group">
            <select
              aria-label="Filter by operation"
              className="select"
              style={{ width: 'auto' }}
              value={operationFilter}
              onChange={(e) => {
                setOperationFilter(e.target.value as AuditOperation | '');
                setPage(1);
              }}
            >
              <option value="">All Operations</option>
              <option value="encrypt">Encrypt</option>
              <option value="decrypt">Decrypt</option>
            </select>

            <select
              aria-label="Filter by source type"
              className="select"
              style={{ width: 'auto' }}
              value={sourceTypeFilter}
              onChange={(e) => {
                setSourceTypeFilter(e.target.value as AuditSourceType | '');
                setPage(1);
              }}
            >
              <option value="">All Sources</option>
              <option value="text">Text</option>
              <option value="file">File</option>
              <option value="mail">Mail</option>
              <option value="excel">Excel</option>
            </select>

            <select
              aria-label="Filter by status"
              className="select"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as AuditStatus | '');
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Operation</th>
                <th>Source</th>
                <th>Artifact / Filename</th>
                <th>Size</th>
                <th>Algorithm</th>
                <th>Key Fingerprint</th>
                <th>User</th>
                <th>Status</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="empty-state">
                    {loading ? 'Loading audit logs...' : 'No audit log entries match your current filters.'}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <span className={`badge ${log.operation === 'encrypt' ? 'badge-cyan' : 'badge-emerald'}`}>
                        {log.operation}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-slate">{log.sourceType}</span>
                    </td>
                    <td>
                      <div className="mono" style={{ fontWeight: 500 }}>
                        {log.artifactName}
                      </div>
                      {log.errorMessage && (
                        <div style={{ fontSize: 11, color: '#fda4af', marginTop: 2 }}>{log.errorMessage}</div>
                      )}
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {formatBytes(log.sizeBytes)}
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {log.algorithm}
                    </td>
                    <td>
                      {log.keyFingerprint ? (
                        <span className="fingerprint">{log.keyFingerprint}</span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td>{log.userEmail}</td>
                    <td>
                      <span className={`badge ${log.status === 'success' ? 'badge-emerald' : 'badge-rose'}`}>
                        {log.status}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {formatTimestamp(log.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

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
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
