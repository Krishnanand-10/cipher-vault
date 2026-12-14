import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Database,
  Download,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  Table2,
  Unlock,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, triggerBrowserDownload } from '../api/client';
import { PassphraseInput } from '../components/PassphraseInput';
import { StatusBanner, type BannerVariant } from '../components/StatusBanner';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DataTable,
  Dropzone,
  EmptyState,
  FingerprintBadge,
  Input,
  Select,
  type DataTableColumn,
  type SelectOption,
} from '../components/ui';
import type { FileRecord, RdbmsPreviewResponse, RdbmsTableInfo } from '../types/api';
import { formatBytes, formatTimestamp, getErrorMessage } from '../utils/format';

export function RdbmsExcelPage() {
  const [tables, setTables] = useState<RdbmsTableInfo[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [preview, setPreview] = useState<RdbmsPreviewResponse | null>(null);
  const [exportsList, setExportsList] = useState<FileRecord[]>([]);
  const [loadingTables, setLoadingTables] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Export + Encrypt state
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [filenamePrefix, setFilenamePrefix] = useState('');
  const [exportErrors, setExportErrors] = useState<{ table?: string; passphrase?: string }>({});
  const [exporting, setExporting] = useState(false);

  // Upload .xlsx.enc decrypt state
  const [uploadEncFile, setUploadEncFile] = useState<File | null>(null);
  const [uploadEncPassphrase, setUploadEncPassphrase] = useState('');
  const [uploadErrors, setUploadErrors] = useState<{ file?: string; passphrase?: string }>({});
  const [decryptingUpload, setDecryptingUpload] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  // Stored export decrypt modal
  const [modalExport, setModalExport] = useState<FileRecord | null>(null);
  const [modalPassphrase, setModalPassphrase] = useState('');
  const [modalError, setModalError] = useState<string | undefined>(undefined);
  const [modalDecrypting, setModalDecrypting] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ variant: BannerVariant; message: string } | null>(null);

  const loadExports = useCallback(async () => {
    try {
      const res = await apiClient.listRdbmsExports();
      setExportsList(res.exports);
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to load encrypted Excel exports.') });
    }
  }, []);

  const loadPreview = useCallback(async (tableName: string) => {
    if (!tableName) return;
    setLoadingPreview(true);
    try {
      const res = await apiClient.previewRdbmsTable(tableName, 50);
      setPreview(res);
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, `Failed to preview table "${tableName}".`) });
    } finally {
      setLoadingPreview(false);
    }
  }, []);

  const loadInitial = useCallback(async () => {
    setLoadingTables(true);
    try {
      const [tablesRes, exportsRes] = await Promise.all([
        apiClient.listRdbmsTables(),
        apiClient.listRdbmsExports(),
      ]);
      setTables(tablesRes.tables);
      setExportsList(exportsRes.exports);
      if (tablesRes.tables.length > 0) {
        const first = tablesRes.tables[0].name;
        setSelectedTable((prev) => prev || first);
      }
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to load RDBMS tables.') });
    } finally {
      setLoadingTables(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (selectedTable) {
      void loadPreview(selectedTable);
    }
  }, [selectedTable, loadPreview]);

  const tableOptions: Array<SelectOption<string>> = useMemo(
    () => tables.map((t) => ({ value: t.name, label: `${t.name} (${t.rowCount} rows)` })),
    [tables]
  );

  const handleExportEncrypt = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const next: { table?: string; passphrase?: string } = {};
    if (!selectedTable) next.table = 'Select a source RDBMS table.';
    if (!exportPassphrase) next.passphrase = 'Enter an encryption passphrase.';
    setExportErrors(next);
    if (Object.keys(next).length > 0) return;

    setExporting(true);
    try {
      const res = await apiClient.exportAndEncryptTable(selectedTable, {
        passphrase: exportPassphrase,
        filenamePrefix: filenamePrefix.trim() || undefined,
      });
      setBanner({
        variant: 'success',
        message: `Generated .xlsx from "${selectedTable}" and encrypted as "${res.file.originalFilename}" (key ${res.file.keyFingerprint}).`,
      });
      toast.success(`Exported & encrypted "${res.file.originalFilename}"`);
      setExportPassphrase('');
      setFilenamePrefix('');
      await loadExports();
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to export and encrypt RDBMS table.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadEncrypted = async (item: FileRecord) => {
    setBanner(null);
    setBusyId(item.id);
    try {
      const downloaded = await apiClient.downloadEncryptedFile(
        item.id,
        `${item.originalFilename}.enc`
      );
      triggerBrowserDownload(downloaded.blob, downloaded.filename);
      toast.info(`Downloaded "${downloaded.filename}"`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to download encrypted artifact.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleDecryptStored = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalExport) return;
    if (!modalPassphrase) {
      setModalError('Enter the matching decryption passphrase.');
      return;
    }

    setModalError(undefined);
    setModalDecrypting(true);
    try {
      const downloaded = await apiClient.decryptStoredExcelExport(
        modalExport.id,
        modalPassphrase,
        modalExport.originalFilename
      );
      triggerBrowserDownload(downloaded.blob, downloaded.filename);
      toast.success(`Restored "${downloaded.filename}"`);
      setBanner({
        variant: 'success',
        message: `Decrypted and downloaded Excel workbook "${downloaded.filename}".`,
      });
      setModalExport(null);
      setModalPassphrase('');
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid passphrase or corrupted Excel artifact.');
      setModalError(msg);
      toast.error(msg);
    } finally {
      setModalDecrypting(false);
    }
  };

  const handleDecryptUpload = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const next: { file?: string; passphrase?: string } = {};
    if (!uploadEncFile) next.file = 'Choose or drop an encrypted .xlsx.enc file.';
    if (!uploadEncPassphrase) next.passphrase = 'Enter the decryption passphrase.';
    setUploadErrors(next);
    if (Object.keys(next).length > 0 || !uploadEncFile) return;

    setDecryptingUpload(true);
    setUploadProgress(40);
    const timer = setInterval(() => {
      setUploadProgress((prev) => (prev !== null && prev < 88 ? prev + 12 : prev));
    }, 180);

    try {
      const downloaded = await apiClient.decryptUploadedExcel(uploadEncFile, uploadEncPassphrase);
      setUploadProgress(100);
      triggerBrowserDownload(downloaded.blob, downloaded.filename);
      toast.success(`Restored "${downloaded.filename}"`);
      setBanner({
        variant: 'success',
        message: `Restored and downloaded Excel workbook "${downloaded.filename}".`,
      });
      setUploadEncFile(null);
      setUploadEncPassphrase('');
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to decrypt uploaded Excel artifact.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      clearInterval(timer);
      setDecryptingUpload(false);
      setTimeout(() => setUploadProgress(null), 350);
    }
  };

  const previewColumns: Array<DataTableColumn<Record<string, unknown>>> = useMemo(
    () =>
      (preview?.columns ?? []).map((col) => ({
        key: col,
        header: col,
        sortValue: (row) => {
          const val = row[col];
          return typeof val === 'number' ? val : String(val ?? '');
        },
        render: (row) => (
          <span className="mono" style={{ fontSize: 12 }}>
            {row[col] === null || row[col] === undefined ? '—' : String(row[col])}
          </span>
        ),
      })),
    [preview?.columns]
  );

  const exportColumns: Array<DataTableColumn<FileRecord>> = useMemo(
    () => [
      {
        key: 'originalFilename',
        header: 'Workbook Filename',
        sortValue: (f) => f.originalFilename,
        render: (item) => (
          <span className="mono" style={{ fontWeight: 600 }}>
            {item.originalFilename}
          </span>
        ),
      },
      {
        key: 'sourceTable',
        header: 'Source Table',
        sortValue: (f) => f.sourceTable ?? '',
        render: (item) => <Badge variant="amber">{item.sourceTable ?? 'rdbms'}</Badge>,
      },
      {
        key: 'originalSizeBytes',
        header: 'Original / Encrypted',
        sortValue: (f) => f.originalSizeBytes,
        render: (item) => (
          <span className="mono" style={{ fontSize: 12 }}>
            {formatBytes(item.originalSizeBytes)} / {formatBytes(item.encryptedSizeBytes)}
          </span>
        ),
      },
      {
        key: 'keyFingerprint',
        header: 'Key Fingerprint',
        render: (item) => <FingerprintBadge fingerprint={item.keyFingerprint} />,
      },
      {
        key: 'createdAt',
        header: 'Created',
        sortValue: (f) => f.createdAt,
        render: (item) => (
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {formatTimestamp(item.createdAt)}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        render: (item) => (
          <div className="btn-group">
            <Button
              variant="secondary"
              size="sm"
              loading={busyId === item.id}
              onClick={() => void handleDownloadEncrypted(item)}
              title="Download encrypted .xlsx.enc artifact"
            >
              <Download size={13} />
              <span>.enc</span>
            </Button>
            <Button
              variant="emerald"
              size="sm"
              disabled={busyId === item.id}
              onClick={() => {
                setModalExport(item);
                setModalPassphrase('');
                setModalError(undefined);
              }}
            >
              <Unlock size={13} />
              <span>Decrypt .xlsx</span>
            </Button>
          </div>
        ),
      },
    ],
    [busyId]
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h1>RDBMS to Encrypted Excel (.xlsx)</h1>
          <p>
            Inspect seeded SQLite tables, export table rows into <span className="mono">.xlsx</span> workbooks
            protected with <span className="mono">CVF1</span> AES-256-GCM encryption, and decrypt stored or uploaded{' '}
            <span className="mono">.xlsx.enc</span> artifacts back to Excel.
          </p>
        </div>
        <Button variant="secondary" loading={loadingTables} onClick={() => void loadInitial()}>
          <RefreshCw size={15} />
          <span>Refresh Tables</span>
        </Button>
      </div>

      {banner && (
        <StatusBanner
          variant={banner.variant}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      <div className="grid-2">
        <Card>
          <CardHeader
            title={
              <>
                <Database size={18} style={{ color: 'var(--accent-cyan)' }} />
                <span>Export &amp; Encrypt RDBMS Table</span>
              </>
            }
            subtitle="Select an allowlisted database table to convert to .xlsx and encrypt."
          />

          <form className="form-stack" noValidate onSubmit={handleExportEncrypt}>
            <div className="form-row">
              <Select
                id="rdbms-table-select"
                label="Source RDBMS Table"
                value={selectedTable}
                options={tableOptions}
                onChange={(val) => {
                  setSelectedTable(val);
                  if (exportErrors.table) setExportErrors((p) => ({ ...p, table: undefined }));
                }}
                placeholder="Choose table..."
                disabled={loadingTables || tables.length === 0}
                error={exportErrors.table}
              />

              <Input
                id="rdbms-filename-prefix"
                type="text"
                label="Filename Prefix (Optional)"
                className="mono"
                placeholder={selectedTable || 'export'}
                value={filenamePrefix}
                onChange={(e) => setFilenamePrefix(e.target.value)}
              />
            </div>

            <PassphraseInput
              id="rdbms-export-passphrase"
              label="Encryption Passphrase"
              value={exportPassphrase}
              onChange={(val) => {
                setExportPassphrase(val);
                if (exportErrors.passphrase) setExportErrors((p) => ({ ...p, passphrase: undefined }));
              }}
              placeholder="Passphrase to encrypt generated .xlsx"
              showStrength
              error={exportErrors.passphrase}
            />

            <div>
              <Button type="submit" variant="primary" loading={exporting} disabled={!selectedTable}>
                {!exporting && <Lock size={15} />}
                <span>{exporting ? 'Generating & Encrypting .xlsx...' : 'Export to .xlsx & Encrypt'}</span>
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader
            title={
              <>
                <FileSpreadsheet size={18} style={{ color: 'var(--accent-emerald)' }} />
                <span>Decrypt Uploaded .xlsx.enc</span>
              </>
            }
            subtitle="Upload an encrypted .xlsx.enc file to restore the downloadable .xlsx workbook."
          />

          <form className="form-stack" noValidate onSubmit={handleDecryptUpload}>
            <Dropzone
              id="rdbms-decrypt-upload-file"
              label="Encrypted Excel Artifact (.xlsx.enc)"
              file={uploadEncFile}
              onFileSelect={(f) => {
                setUploadEncFile(f);
                if (uploadErrors.file) setUploadErrors((p) => ({ ...p, file: undefined }));
              }}
              accept=".enc,application/octet-stream"
              hint="Accepts .xlsx.enc files (max 25 MB)"
              progress={uploadProgress}
              error={uploadErrors.file}
              disabled={decryptingUpload}
            />

            <PassphraseInput
              id="rdbms-decrypt-upload-passphrase"
              label="Decryption Passphrase"
              value={uploadEncPassphrase}
              onChange={(val) => {
                setUploadEncPassphrase(val);
                if (uploadErrors.passphrase) setUploadErrors((p) => ({ ...p, passphrase: undefined }));
              }}
              placeholder="Passphrase used during export"
              error={uploadErrors.passphrase}
            />

            <div>
              <Button type="submit" variant="emerald" loading={decryptingUpload}>
                {!decryptingUpload && <Unlock size={15} />}
                <span>{decryptingUpload ? 'Restoring .xlsx...' : 'Decrypt & Download .xlsx'}</span>
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <Card>
        <CardHeader
          title={
            <>
              <Table2 size={18} style={{ color: 'var(--accent-cyan)' }} />
              <span>Table Preview: {preview?.tableName ?? selectedTable ?? '—'}</span>
            </>
          }
          subtitle={
            preview
              ? `Showing ${preview.rows.length} of ${preview.totalRows} rows (${preview.columns.length} columns)`
              : 'Select a table to inspect its rows prior to Excel export.'
          }
          actions={
            selectedTable ? (
              <Button
                variant="secondary"
                size="sm"
                loading={loadingPreview}
                onClick={() => void loadPreview(selectedTable)}
              >
                <RefreshCw size={14} />
                <span>Reload Preview</span>
              </Button>
            ) : undefined
          }
        />

        <DataTable
          columns={previewColumns}
          rows={preview?.rows ?? []}
          rowKey={(_row, idx) => `${selectedTable}-${idx}`}
          loading={loadingPreview}
          emptyState={
            <EmptyState
              icon={<Database size={20} />}
              title="No preview rows available"
              description="Select a seeded RDBMS table above to inspect its columns and rows."
            />
          }
        />
      </Card>

      <Card>
        <CardHeader
          title="Encrypted Excel Exports"
          subtitle="Stored encrypted .xlsx workbooks generated from RDBMS tables."
          actions={
            <Button variant="secondary" size="sm" onClick={() => void loadExports()}>
              <RefreshCw size={14} />
              <span>Refresh</span>
            </Button>
          }
        />

        <DataTable
          columns={exportColumns}
          rows={exportsList}
          rowKey={(item) => item.id}
          initialSortKey="createdAt"
          initialSortDir="desc"
          emptyState={
            <EmptyState
              icon={<FileSpreadsheet size={20} />}
              title="No encrypted Excel exports yet"
              description="Use Export & Encrypt RDBMS Table above to generate a protected .xlsx workbook."
            />
          }
        />
      </Card>

      {modalExport && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="decrypt-excel-modal-title">
          <div className="modal-card">
            <div className="ui-card-header">
              <div>
                <h3 id="decrypt-excel-modal-title" className="ui-card-title">
                  Decrypt to .xlsx Workbook
                </h3>
                <p className="ui-card-subtitle mono">{modalExport.originalFilename}</p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setModalExport(null)}
                aria-label="Close modal"
              >
                <X size={15} />
              </Button>
            </div>

            <form className="form-stack" noValidate onSubmit={handleDecryptStored}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--text-muted)' }}>
                <span>Key Fingerprint:</span>
                <FingerprintBadge fingerprint={modalExport.keyFingerprint} />
              </div>

              <PassphraseInput
                id="modal-excel-passphrase"
                label="Decryption Passphrase"
                value={modalPassphrase}
                onChange={(val) => {
                  setModalPassphrase(val);
                  if (modalError) setModalError(undefined);
                }}
                placeholder="Enter matching passphrase"
                error={modalError}
              />

              <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                <Button variant="secondary" onClick={() => setModalExport(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="emerald" loading={modalDecrypting}>
                  {!modalDecrypting && <FileSpreadsheet size={14} />}
                  <span>{modalDecrypting ? 'Decrypting...' : 'Decrypt & Download .xlsx'}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
