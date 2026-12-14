import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  FileKey2,
  FileLock2,
  RefreshCw,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { apiClient, triggerBrowserDownload } from '../api/client';
import { PassphraseInput } from '../components/PassphraseInput';
import { StatusBanner, type BannerVariant } from '../components/StatusBanner';
import type { FileRecord, FileSourceType } from '../types/api';
import { formatBytes, formatTimestamp, getErrorMessage } from '../utils/format';

export function FileVaultPage() {
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [sourceFilter, setSourceFilter] = useState<FileSourceType | 'all'>('file');
  const [listLoading, setListLoading] = useState(true);

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [encryptPassphrase, setEncryptPassphrase] = useState('');
  const [encryptLoading, setEncryptLoading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [decryptUploadFile, setDecryptUploadFile] = useState<File | null>(null);
  const [decryptUploadPassphrase, setDecryptUploadPassphrase] = useState('');
  const [decryptUploadLoading, setDecryptUploadLoading] = useState(false);
  const decryptUploadInputRef = useRef<HTMLInputElement | null>(null);

  const [modalFile, setModalFile] = useState<FileRecord | null>(null);
  const [modalPassphrase, setModalPassphrase] = useState('');
  const [modalLoading, setModalLoading] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ variant: BannerVariant; message: string } | null>(null);

  const loadFiles = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await apiClient.listFiles(sourceFilter);
      setFiles(res.files);
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to load vault files.') });
    } finally {
      setListLoading(false);
    }
  }, [sourceFilter]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const handleUploadEncrypt = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    if (!uploadFile || !encryptPassphrase) {
      setBanner({ variant: 'error', message: 'Select a file and enter an encryption passphrase.' });
      return;
    }

    setEncryptLoading(true);
    try {
      const res = await apiClient.encryptFile(uploadFile, encryptPassphrase);
      setBanner({
        variant: 'success',
        message: `Encrypted "${res.file.originalFilename}" (${res.file.keyFingerprint}) and stored in your vault.`,
      });
      setUploadFile(null);
      setEncryptPassphrase('');
      if (uploadInputRef.current) uploadInputRef.current.value = '';
      await loadFiles();
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'File encryption failed.') });
    } finally {
      setEncryptLoading(false);
    }
  };

  const handleDecryptUpload = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    if (!decryptUploadFile || !decryptUploadPassphrase) {
      setBanner({ variant: 'error', message: 'Select an encrypted .enc file and enter its passphrase.' });
      return;
    }

    setDecryptUploadLoading(true);
    try {
      const downloaded = await apiClient.decryptUploadedFile(decryptUploadFile, decryptUploadPassphrase);
      triggerBrowserDownload(downloaded.blob, downloaded.filename);
      setBanner({
        variant: 'success',
        message: `Decrypted and downloaded "${downloaded.filename}".`,
      });
      setDecryptUploadFile(null);
      setDecryptUploadPassphrase('');
      if (decryptUploadInputRef.current) decryptUploadInputRef.current.value = '';
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to decrypt uploaded file.') });
    } finally {
      setDecryptUploadLoading(false);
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
      setBanner({
        variant: 'info',
        message: `Downloaded encrypted artifact "${downloaded.filename}".`,
      });
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to download encrypted artifact.') });
    } finally {
      setBusyId(null);
    }
  };

  const handleModalDecrypt = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalFile) return;

    setModalLoading(true);
    try {
      const downloaded = await apiClient.decryptStoredFile(
        modalFile.id,
        modalPassphrase,
        modalFile.originalFilename
      );
      triggerBrowserDownload(downloaded.blob, downloaded.filename);
      setBanner({
        variant: 'success',
        message: `Decrypted and downloaded "${downloaded.filename}".`,
      });
      setModalFile(null);
      setModalPassphrase('');
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Invalid passphrase or corrupted artifact.') });
    } finally {
      setModalLoading(false);
    }
  };

  const handleDelete = async (item: FileRecord) => {
    setBanner(null);
    setBusyId(item.id);
    try {
      await apiClient.deleteFile(item.id);
      setFiles((prev) => prev.filter((f) => f.id !== item.id));
      setBanner({
        variant: 'info',
        message: `Removed "${item.originalFilename}" from vault.`,
      });
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to delete file.') });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Encrypted File Vault</h1>
          <p>
            Upload files up to 25 MB to encrypt into <span className="mono">CVF1</span> binary artifacts, download
            encrypted <span className="mono">.enc</span> copies, or decrypt stored and uploaded files.
          </p>
        </div>
      </div>

      {banner && (
        <StatusBanner
          variant={banner.variant}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      <div className="grid-2">
        {/* Upload & Encrypt */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Upload size={18} style={{ color: 'var(--accent-cyan-hover)' }} />
                <span>Upload &amp; Encrypt File</span>
              </h2>
              <p className="card-subtitle">Encrypts binary contents with AES-256-GCM before storing on disk.</p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleUploadEncrypt}>
            <div className="field">
              <label className="field-label" htmlFor="vault-upload-file">
                <span>Source File (max 25 MB)</span>
                {uploadFile && <span className="field-hint mono">{formatBytes(uploadFile.size)}</span>}
              </label>
              <input
                ref={uploadInputRef}
                id="vault-upload-file"
                type="file"
                className="input"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                required
              />
            </div>

            <PassphraseInput
              id="vault-encrypt-passphrase"
              label="Encryption Passphrase"
              value={encryptPassphrase}
              onChange={setEncryptPassphrase}
              placeholder="Passphrase to lock this file"
            />

            <button type="submit" className="btn btn-primary" disabled={encryptLoading}>
              <FileLock2 size={15} />
              <span>{encryptLoading ? 'Encrypting & Uploading...' : 'Encrypt & Store in Vault'}</span>
            </button>
          </form>
        </section>

        {/* Upload .enc & Decrypt */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <FileKey2 size={18} style={{ color: 'var(--accent-emerald)' }} />
                <span>Decrypt Uploaded .enc File</span>
              </h2>
              <p className="card-subtitle">Restore any locally saved CVF1 .enc artifact back to its original file.</p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleDecryptUpload}>
            <div className="field">
              <label className="field-label" htmlFor="vault-decrypt-upload-file">
                <span>Encrypted .enc Artifact</span>
                {decryptUploadFile && (
                  <span className="field-hint mono">{formatBytes(decryptUploadFile.size)}</span>
                )}
              </label>
              <input
                ref={decryptUploadInputRef}
                id="vault-decrypt-upload-file"
                type="file"
                className="input"
                onChange={(e) => setDecryptUploadFile(e.target.files?.[0] ?? null)}
                required
              />
            </div>

            <PassphraseInput
              id="vault-decrypt-upload-passphrase"
              label="Decryption Passphrase"
              value={decryptUploadPassphrase}
              onChange={setDecryptUploadPassphrase}
              placeholder="Passphrase used when file was encrypted"
            />

            <button type="submit" className="btn btn-emerald" disabled={decryptUploadLoading}>
              <Unlock size={15} />
              <span>{decryptUploadLoading ? 'Decrypting...' : 'Decrypt & Download File'}</span>
            </button>
          </form>
        </section>
      </div>

      {/* Vault List */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Stored Vault Artifacts</h2>
            <p className="card-subtitle">Encrypted files owned by your account.</p>
          </div>
          <div className="btn-group">
            <select
              aria-label="Filter vault source type"
              className="select"
              style={{ width: 'auto' }}
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as FileSourceType | 'all')}
            >
              <option value="file">Uploaded Files Only</option>
              <option value="excel">Excel Exports Only</option>
              <option value="all">All Vault Artifacts</option>
            </select>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadFiles()} disabled={listLoading}>
              <RefreshCw size={14} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Filename</th>
                <th>Type</th>
                <th>Original / Encrypted</th>
                <th>Key Fingerprint</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {files.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state">
                    {listLoading ? 'Loading encrypted vault artifacts...' : 'No encrypted artifacts in this view yet.'}
                  </td>
                </tr>
              ) : (
                files.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="mono" style={{ fontWeight: 600 }}>
                        {item.originalFilename}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {item.mimeType}
                        {item.sourceTable ? ` • table: ${item.sourceTable}` : ''}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${item.sourceType === 'excel' ? 'badge-amber' : 'badge-cyan'}`}>
                        {item.sourceType}
                      </span>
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
                          title="Download encrypted .enc blob"
                        >
                          <Download size={13} />
                          <span>.enc</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-emerald btn-sm"
                          onClick={() => {
                            setModalFile(item);
                            setModalPassphrase('');
                          }}
                          disabled={busyId === item.id}
                        >
                          <Unlock size={13} />
                          <span>Decrypt</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => void handleDelete(item)}
                          disabled={busyId === item.id}
                          aria-label={`Delete ${item.originalFilename}`}
                        >
                          <Trash2 size={13} />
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

      {modalFile && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="decrypt-file-modal-title">
          <div className="modal-card">
            <div className="card-header">
              <div>
                <h3 id="decrypt-file-modal-title" className="card-title">
                  Decrypt Vault File
                </h3>
                <p className="card-subtitle mono">{modalFile.originalFilename}</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModalFile(null)}
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleModalDecrypt}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
                <span>Expected Key Fingerprint:</span>
                <span className="fingerprint">{modalFile.keyFingerprint}</span>
              </div>

              <PassphraseInput
                id="modal-decrypt-passphrase"
                label="Decryption Passphrase"
                value={modalPassphrase}
                onChange={setModalPassphrase}
                placeholder="Enter matching passphrase"
              />

              <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalFile(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-emerald" disabled={modalLoading}>
                  <Unlock size={14} />
                  <span>{modalLoading ? 'Decrypting...' : 'Decrypt & Download'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
