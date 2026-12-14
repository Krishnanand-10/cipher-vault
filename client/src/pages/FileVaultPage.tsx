import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileKey2,
  FileLock2,
  FolderLock,
  RefreshCw,
  Trash2,
  Unlock,
  Upload,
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
  Select,
  type DataTableColumn,
  type SelectOption,
} from '../components/ui';
import type { FileRecord, FileSourceType } from '../types/api';
import { formatBytes, formatTimestamp, getErrorMessage } from '../utils/format';

const SOURCE_OPTIONS: Array<SelectOption<FileSourceType | 'all'>> = [
  { value: 'file', label: 'Uploaded Files Only' },
  { value: 'excel', label: 'Excel Exports Only' },
  { value: 'all', label: 'All Vault Artifacts' },
];

export function FileVaultPage() {
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [sourceFilter, setSourceFilter] = useState<FileSourceType | 'all'>('file');
  const [listLoading, setListLoading] = useState(true);

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [encryptPassphrase, setEncryptPassphrase] = useState('');
  const [encryptErrors, setEncryptErrors] = useState<{ file?: string; passphrase?: string }>({});
  const [encryptLoading, setEncryptLoading] = useState(false);
  const [encryptProgress, setEncryptProgress] = useState<number | null>(null);

  const [decryptUploadFile, setDecryptUploadFile] = useState<File | null>(null);
  const [decryptUploadPassphrase, setDecryptUploadPassphrase] = useState('');
  const [decryptErrors, setDecryptErrors] = useState<{ file?: string; passphrase?: string }>({});
  const [decryptUploadLoading, setDecryptUploadLoading] = useState(false);
  const [decryptProgress, setDecryptProgress] = useState<number | null>(null);

  const [modalFile, setModalFile] = useState<FileRecord | null>(null);
  const [modalPassphrase, setModalPassphrase] = useState('');
  const [modalError, setModalError] = useState<string | undefined>(undefined);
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

    const nextErrors: { file?: string; passphrase?: string } = {};
    if (!uploadFile) nextErrors.file = 'Choose or drop a file (up to 25 MB) to encrypt.';
    if (!encryptPassphrase) nextErrors.passphrase = 'Enter an encryption passphrase.';
    setEncryptErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !uploadFile) return;

    setEncryptLoading(true);
    setEncryptProgress(35);
    const timer = setInterval(() => {
      setEncryptProgress((prev) => (prev !== null && prev < 88 ? prev + 12 : prev));
    }, 180);

    try {
      const res = await apiClient.encryptFile(uploadFile, encryptPassphrase);
      setEncryptProgress(100);
      const msg = `Encrypted "${res.file.originalFilename}" (${res.file.keyFingerprint}) and stored in your vault.`;
      setBanner({ variant: 'success', message: msg });
      toast.success(`Encrypted "${res.file.originalFilename}"`);
      setUploadFile(null);
      setEncryptPassphrase('');
      await loadFiles();
    } catch (err) {
      const msg = getErrorMessage(err, 'File encryption failed.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      clearInterval(timer);
      setEncryptLoading(false);
      setTimeout(() => setEncryptProgress(null), 350);
    }
  };

  const handleDecryptUpload = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const nextErrors: { file?: string; passphrase?: string } = {};
    if (!decryptUploadFile) nextErrors.file = 'Choose or drop an encrypted .enc artifact.';
    if (!decryptUploadPassphrase) nextErrors.passphrase = 'Enter the decryption passphrase.';
    setDecryptErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !decryptUploadFile) return;

    setDecryptUploadLoading(true);
    setDecryptProgress(40);
    const timer = setInterval(() => {
      setDecryptProgress((prev) => (prev !== null && prev < 88 ? prev + 12 : prev));
    }, 180);

    try {
      const downloaded = await apiClient.decryptUploadedFile(decryptUploadFile, decryptUploadPassphrase);
      setDecryptProgress(100);
      triggerBrowserDownload(downloaded.blob, downloaded.filename);
      setBanner({ variant: 'success', message: `Decrypted and downloaded "${downloaded.filename}".` });
      toast.success(`Restored "${downloaded.filename}"`);
      setDecryptUploadFile(null);
      setDecryptUploadPassphrase('');
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to decrypt uploaded file.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      clearInterval(timer);
      setDecryptUploadLoading(false);
      setTimeout(() => setDecryptProgress(null), 350);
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
      toast.info(`Downloaded encrypted artifact "${downloaded.filename}"`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to download encrypted artifact.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleModalDecrypt = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalFile) return;

    if (!modalPassphrase) {
      setModalError('Enter the passphrase used to encrypt this file.');
      return;
    }
    setModalError(undefined);
    setModalLoading(true);

    try {
      const downloaded = await apiClient.decryptStoredFile(
        modalFile.id,
        modalPassphrase,
        modalFile.originalFilename
      );
      triggerBrowserDownload(downloaded.blob, downloaded.filename);
      toast.success(`Decrypted "${downloaded.filename}"`);
      setBanner({ variant: 'success', message: `Decrypted and downloaded "${downloaded.filename}".` });
      setModalFile(null);
      setModalPassphrase('');
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid passphrase or corrupted artifact.');
      setModalError(msg);
      toast.error(msg);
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
      toast.info(`Removed "${item.originalFilename}" from vault`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to delete file.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const columns: Array<DataTableColumn<FileRecord>> = useMemo(
    () => [
      {
        key: 'originalFilename',
        header: 'Filename',
        sortValue: (f) => f.originalFilename,
        render: (item) => (
          <div>
            <div className="mono" style={{ fontWeight: 600 }}>
              {item.originalFilename}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {item.mimeType}
              {item.sourceTable ? ` · table: ${item.sourceTable}` : ''}
            </div>
          </div>
        ),
      },
      {
        key: 'sourceType',
        header: 'Type',
        sortValue: (f) => f.sourceType,
        render: (item) => (
          <Badge variant={item.sourceType === 'excel' ? 'amber' : 'cyan'}>{item.sourceType}</Badge>
        ),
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
              title="Download encrypted .enc blob"
            >
              <Download size={13} />
              <span>.enc</span>
            </Button>
            <Button
              variant="emerald"
              size="sm"
              disabled={busyId === item.id}
              onClick={() => {
                setModalFile(item);
                setModalPassphrase('');
                setModalError(undefined);
              }}
            >
              <Unlock size={13} />
              <span>Decrypt</span>
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={busyId === item.id}
              onClick={() => void handleDelete(item)}
              aria-label={`Delete ${item.originalFilename}`}
            >
              <Trash2 size={13} />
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
        <Card>
          <CardHeader
            title={
              <>
                <Upload size={18} style={{ color: 'var(--accent-cyan)' }} />
                <span>Upload &amp; Encrypt File</span>
              </>
            }
            subtitle="Encrypts binary contents with AES-256-GCM before storing on disk."
          />

          <form className="form-stack" noValidate onSubmit={handleUploadEncrypt}>
            <Dropzone
              id="vault-upload-file"
              label="Source File"
              file={uploadFile}
              onFileSelect={(f) => {
                setUploadFile(f);
                if (encryptErrors.file) setEncryptErrors((prev) => ({ ...prev, file: undefined }));
              }}
              progress={encryptProgress}
              error={encryptErrors.file}
              disabled={encryptLoading}
            />

            <PassphraseInput
              id="vault-encrypt-passphrase"
              label="Encryption Passphrase"
              value={encryptPassphrase}
              onChange={(val) => {
                setEncryptPassphrase(val);
                if (encryptErrors.passphrase) setEncryptErrors((prev) => ({ ...prev, passphrase: undefined }));
              }}
              placeholder="Passphrase to lock this file"
              showStrength
              error={encryptErrors.passphrase}
            />

            <div>
              <Button type="submit" variant="primary" loading={encryptLoading}>
                {!encryptLoading && <FileLock2 size={15} />}
                <span>{encryptLoading ? 'Encrypting & Uploading...' : 'Encrypt & Store in Vault'}</span>
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader
            title={
              <>
                <FileKey2 size={18} style={{ color: 'var(--accent-emerald)' }} />
                <span>Decrypt Uploaded .enc File</span>
              </>
            }
            subtitle="Restore any locally saved CVF1 .enc artifact back to its original file."
          />

          <form className="form-stack" noValidate onSubmit={handleDecryptUpload}>
            <Dropzone
              id="vault-decrypt-upload-file"
              label="Encrypted .enc Artifact"
              file={decryptUploadFile}
              onFileSelect={(f) => {
                setDecryptUploadFile(f);
                if (decryptErrors.file) setDecryptErrors((prev) => ({ ...prev, file: undefined }));
              }}
              accept=".enc,application/octet-stream"
              hint="Accepts .enc files (max 25 MB)"
              progress={decryptProgress}
              error={decryptErrors.file}
              disabled={decryptUploadLoading}
            />

            <PassphraseInput
              id="vault-decrypt-upload-passphrase"
              label="Decryption Passphrase"
              value={decryptUploadPassphrase}
              onChange={(val) => {
                setDecryptUploadPassphrase(val);
                if (decryptErrors.passphrase) setDecryptErrors((prev) => ({ ...prev, passphrase: undefined }));
              }}
              placeholder="Passphrase used when file was encrypted"
              error={decryptErrors.passphrase}
            />

            <div>
              <Button type="submit" variant="emerald" loading={decryptUploadLoading}>
                {!decryptUploadLoading && <Unlock size={15} />}
                <span>{decryptUploadLoading ? 'Decrypting...' : 'Decrypt & Download File'}</span>
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Stored Vault Artifacts"
          subtitle="Encrypted files owned by your account."
          actions={
            <>
              <Select
                ariaLabel="Filter vault source type"
                value={sourceFilter}
                options={SOURCE_OPTIONS}
                onChange={setSourceFilter}
                style={{ minWidth: 195 }}
              />
              <Button variant="secondary" size="sm" loading={listLoading} onClick={() => void loadFiles()}>
                <RefreshCw size={14} />
                <span>Refresh</span>
              </Button>
            </>
          }
        />

        <DataTable
          columns={columns}
          rows={files}
          rowKey={(item) => item.id}
          loading={listLoading}
          initialSortKey="createdAt"
          initialSortDir="desc"
          emptyState={
            <EmptyState
              icon={<FolderLock size={20} />}
              title="No encrypted artifacts in this view"
              description="Drag a file into the Upload & Encrypt dropzone above to secure it in your vault."
              action={
                sourceFilter !== 'all' ? (
                  <Button variant="secondary" size="sm" onClick={() => setSourceFilter('all')}>
                    Show All Artifacts
                  </Button>
                ) : undefined
              }
            />
          }
        />
      </Card>

      {modalFile && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="decrypt-file-modal-title">
          <div className="modal-card">
            <div className="ui-card-header">
              <div>
                <h3 id="decrypt-file-modal-title" className="ui-card-title">
                  Decrypt Vault File
                </h3>
                <p className="ui-card-subtitle mono">{modalFile.originalFilename}</p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setModalFile(null)}
                aria-label="Close modal"
              >
                <X size={15} />
              </Button>
            </div>

            <form className="form-stack" noValidate onSubmit={handleModalDecrypt}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--text-muted)' }}>
                <span>Expected Key Fingerprint:</span>
                <FingerprintBadge fingerprint={modalFile.keyFingerprint} />
              </div>

              <PassphraseInput
                id="modal-decrypt-passphrase"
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
                <Button variant="secondary" onClick={() => setModalFile(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="emerald" loading={modalLoading}>
                  {!modalLoading && <Unlock size={14} />}
                  <span>{modalLoading ? 'Decrypting...' : 'Decrypt & Download'}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
