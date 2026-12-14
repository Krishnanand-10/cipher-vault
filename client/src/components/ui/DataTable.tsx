import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Copy } from 'lucide-react';
import { toast } from 'sonner';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
  width?: string;
}

interface DataTableProps<T> {
  columns: Array<DataTableColumn<T>>;
  rows: T[];
  rowKey: (row: T, index: number) => string;
  loading?: boolean;
  skeletonRows?: number;
  emptyState?: React.ReactNode;
  initialSortKey?: string;
  initialSortDir?: 'asc' | 'desc';
}

export function FingerprintBadge({ fingerprint }: { fingerprint: string | null | undefined }) {
  if (!fingerprint) {
    return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  }
  const short = fingerprint.length > 10 ? `${fingerprint.slice(0, 8)}…${fingerprint.slice(-4)}` : fingerprint;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fingerprint);
      toast.success(`Copied key fingerprint ${fingerprint}`);
    } catch {
      toast.error('Unable to copy fingerprint to clipboard');
    }
  };

  return (
    <button
      type="button"
      className="fingerprint-btn"
      title={`Key fingerprint: ${fingerprint} (click to copy)`}
      onClick={() => void handleCopy()}
    >
      <span>{short}</span>
      <Copy size={11} aria-hidden="true" />
    </button>
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  skeletonRows = 4,
  emptyState,
  initialSortKey,
  initialSortDir = 'desc',
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(initialSortKey ?? null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(initialSortDir);

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const getVal = col.sortValue;
    return [...rows].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      if (av === bv) return 0;
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [columns, rows, sortDir, sortKey]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} style={col.width ? { width: col.width } : undefined}>
                {col.sortValue ? (
                  <button
                    type="button"
                    className="th-sort-btn"
                    onClick={() => toggleSort(col.key)}
                  >
                    <span>{col.header}</span>
                    {sortKey === col.key ? (
                      sortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                    ) : (
                      <ArrowUpDown size={12} style={{ opacity: 0.55 }} />
                    )}
                  </button>
                ) : (
                  col.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            Array.from({ length: skeletonRows }).map((_, rIdx) => (
              <tr key={`skeleton-${rIdx}`}>
                {columns.map((col) => (
                  <td key={col.key}>
                    <div className="skeleton-line" style={{ width: '75%' }} />
                  </td>
                ))}
              </tr>
            ))
          ) : sortedRows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} style={{ padding: 0 }}>
                {emptyState ?? (
                  <div className="empty-state">No records to display.</div>
                )}
              </td>
            </tr>
          ) : (
            sortedRows.map((row, idx) => (
              <tr key={rowKey(row, idx)}>
                {columns.map((col) => (
                  <td key={col.key}>{col.render(row)}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
