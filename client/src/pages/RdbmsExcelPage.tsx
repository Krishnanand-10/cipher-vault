import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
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
import { apiClient, triggerBrowserDownload } from '../api/client';
import { PassphraseInput } from '../components/PassphraseInput';
import { StatusBanner, type BannerVariant } from '../components/StatusBanner';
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
  const [exporting, setExporting] = useState(false);

  // Upload .xlsx.enc decrypt state
  const [uploadEncFile, setUploadEncFile] = useState<File | null>(null);
  const [uploadEncPassphrase, setUploadEncPassphrase] = useState('');
  const [decryptingUpload, setDecryptingUpload] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // Stored export decrypt modal
  const [modalExport, setModalExport] = useState<FileRecord | null>(null);
  const [modalPassphrase, setModalPassphrase] = useState('');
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

  const handleExportEncrypt = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    if (!selectedTable || !exportPassphrase) {
      setBanner({ variant: 'error', message: 'Select an RDBMS table and enter an encryption passphrase.' });
      return;
    }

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
      setExportPassphrase('');
      setFilenamePrefix('');
      await loadExports();
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to export and encrypt RDBMS table.') });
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
      setBanner({ variant: 'info', message: `Downloaded encrypted Excel artifact "${downloaded.filename}".` });
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to download encrypted artifact.') });
    } finally {
      setBusyId(null);
    }
  };

  const handleDecryptStored = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalExport) return;

    setModalDecrypting(true);
    try {
      const downloaded = await apiClient.decryptStoredExcelExport(
        modalExport.id,
        modalPassphrase,
        modalExport.originalFilename
      );
      triggerBrowserDownload(downloaded.blob, downloaded.filename);
      setBanner({
        variant: 'success',
        message: `Decrypted and downloaded Excel workbook "${downloaded.filename}".`,
      });
      setModalExport(null);
      setModalPassphrase('');
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Invalid passphrase or corrupted Excel artifact.') });
    } finally {
      setModalDecrypting(false);
    }
  };

  const handleDecryptUpload = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    if (!uploadEncFile || !uploadEncPassphrase) {
      setBanner({ variant: 'error', message: 'Select an encrypted .xlsx.enc file and enter its passphrase.' });
      return;
    }

    setDecryptingUpload(true);
    try {
      const downloaded = await apiClient.decryptUploadedExcel(uploadEncFile, uploadEncPassphrase);
      triggerBrowserDownload(downloaded.blob, downloaded.filename);
      setBanner({
        variant: 'success',
        message: `Restored and downloaded Excel workbook "${downloaded.filename}".`,
      });
      setUploadEncFile(null);
      setUploadEncPassphrase('');
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to decrypt uploaded Excel artifact.') });
    } finally {
      setDecryptingUpload(false);
    }
  };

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
        <button type="button" className="btn btn-secondary" onClick={() => void loadInitial()} disabled={loadingTables}>
          <RefreshCw size={15} />
          <span>Refresh Tables</span>
        </button>
      </div>

      {banner && (
        <StatusBanner
          variant={banner.variant}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* Table Selector & Export Action */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Database size={18} style={{ color: 'var(--accent-cyan-hover)' }} />
                <span>Export &amp; Encrypt RDBMS Table</span>
              </h2>
              <p className="card-subtitle">Select an allowlisted database table to convert to .xlsx and encrypt.</p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleExportEncrypt}>
            <div className="form-row">
              <div className="field">
                <label className="field-label" htmlFor="rdbms-table-select">
                  Source RDBMS Table
                </label>
                <select
                  id="rdbms-table-select"
                  className="select mono"
                  value={selectedTable}
                  onChange={(e) => setSelectedTable(e.target.value)}
                  disabled={loadingTables || tables.length === 0}
                >
                  {tables.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name} ({t.rowCount} rows)
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="rdbms-filename-prefix">
                  Filename Prefix (Optional)
                </label>
                <input
                  id="rdbms-filename-prefix"
                  type="text"
                  className="input mono"
                  placeholder={selectedTable || 'export'}
                  value={filenamePrefix}
                  onChange={(e) => setFilenamePrefix(e.target.value)}
                />
              </div>
            </div>

            <PassphraseInput
              id="rdbms-export-passphrase"
              label="Encryption Passphrase"
              value={exportPassphrase}
              onChange={setExportPassphrase}
              placeholder="Passphrase to encrypt generated .xlsx"
            />

            <button type="submit" className="btn btn-primary" disabled={exporting || !selectedTable}>
              <Lock size={15} />
              <span>{exporting ? 'Generating & Encrypting .xlsx...' : 'Export to .xlsx & Encrypt'}</span>
            </button>
          </form>
        </section>

        {/* Decrypt Uploaded .xlsx.enc */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <FileSpreadsheet size={18} style={{ color: 'var(--accent-emerald)' }} />
                <span>Decrypt Uploaded .xlsx.enc</span>
              </h2>
              <p className="card-subtitle">Upload an encrypted .xlsx.enc file to restore the downloadable .xlsx workbook.</p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleDecryptUpload}>
            <div className="field">
              <label className="field-label" htmlFor="rdbms-decrypt-upload-file">
                <span>Encrypted Excel Artifact (.xlsx.enc)</span>
                {uploadEncFile && (
                  <span className="field-hint mono">{formatBytes(uploadEncFile.size)}</span>
                )}
              </label>
              <input
                ref={uploadInputRef}
                id="rdbms-decrypt-upload-file"
                type="file"
                className="input"
                onChange={(e) => setUploadEncFile(e.target.files?.[0] ?? null)}
                required
              />
            </div>

            <PassphraseInput
              id="rdbms-decrypt-upload-passphrase"
              label="Decryption Passphrase"
              value={uploadEncPassphrase}
              onChange={setUploadEncPassphrase}
              placeholder="Passphrase used during export"
            />

            <button type="submit" className="btn btn-emerald" disabled={decryptingUpload}>
              <Unlock size={15} />
              <span>{decryptingUpload ? 'Restoring .xlsx...' : 'Decrypt & Download .xlsx'}</span>
            </button>
          </form>
        </section>
      </div>

      {/* Live RDBMS Preview */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Table2 size={18} style={{ color: 'var(--accent-cyan-hover)' }} />
              <span>Table Preview: {preview?.tableName ?? selectedTable ?? '—'}</span>
            </h2>
            <p className="card-subtitle">
              {preview
                ? `Showing ${preview.rows.length} of ${preview.totalRows} rows (${preview.columns.length} columns)`
                : 'Select a table to inspect its rows prior to Excel export.'}
            </p>
          </div>
          {selectedTable && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void loadPreview(selectedTable)}
              disabled={loadingPreview}
            >
              <RefreshCw size={14} />
              <span>Reload Preview</span>
            </button>
          )}
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {(preview?.columns ?? []).map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!preview || preview.rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(preview?.columns.length ?? 1, 1)} className="empty-state">
                    {loadingPreview ? 'Loading table rows...' : 'No rows available in this table.'}
                  </td>
                </tr>
              ) : (
                preview.rows.map((row, idx) => (
                  <tr key={idx}>
                    {preview.columns.map((col) => (
                      <td key={col} className="mono" style={{ fontSize: 12 }}>
                        {row[col] === null || row[col] === undefined ? '—' : String(row[col])}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Stored Encrypted Excel Exports */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Encrypted Excel Exports</h2>
            <p className="card-subtitle">Stored encrypted .xlsx workbooks generated from RDBMS tables.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadExports()}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Workbook Filename</th>
                <th>Source Table</th>
                <th>Original / Encrypted</th>
                <th>Key Fingerprint</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {exportsList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state">
                    No encrypted Excel exports yet. Export a table above to create one.
                  </td>
                </tr>
              ) : (
                exportsList.map((item) => (
                  <tr key={item.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {item.originalFilename}
                    </td>
                    <td>
                      <span className="badge badge-amber">{item.sourceTable ?? 'rdbms'}</span>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {formatBytes(item.originalSizeBytes)} / {formatBytes(item.encryptedSizeBytes)}
                    </td>
                    <td>
                      <span className="fingerprint">{item.keyFingerprint}</span>
                    </td>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {formatTimestamp(item.createdAt)}
                    </td>
                    <td>
                      <div className="btn-group">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void handleDownloadEncrypted(item)}
                          disabled={busyId === item.id}
                          title="Download encrypted .xlsx.enc artifact"
                        >
                          <Download size={13} />
                          <span>.enc</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-emerald btn-sm"
                          onClick={() => {
                            setModalExport(item);
                            setModalPassphrase('');
                          }}
                          disabled={busyId === item.id}
                        >
                          <Unlock size={13} />
                          <span>Decrypt .xlsx</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalExport && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="decrypt-excel-modal-title">
          <div className="modal-card">
            <div className="card-header">
              <div>
                <h3 id="decrypt-excel-modal-title" className="card-title">
                  Decrypt to .xlsx Workbook
                </h3>
                <p className="card-subtitle mono">{modalExport.originalFilename}</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModalExport(null)}
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleDecryptStored}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
                <span>Key Fingerprint:</span>
                <span className="fingerprint">{modalExport.keyFingerprint}</span>
              </div>

              <PassphraseInput
                id="modal-excel-passphrase"
                label="Decryption Passphrase"
                value={modalPassphrase}
                onChange={setModalPassphrase}
                placeholder="Enter matching passphrase"
              />

              <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalExport(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-emerald" disabled={modalDecrypting}>
                  <FileSpreadsheet size={14} />
                  <span>{modalDecrypting ? 'Decrypting...' : 'Decrypt & Download .xlsx'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
