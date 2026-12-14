import { FormEvent, useState } from 'react';
import { ArrowRightLeft, Check, Copy, Download, KeyRound, Lock, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, triggerBrowserDownload } from '../api/client';
import { PassphraseInput } from '../components/PassphraseInput';
import { StatusBanner, type BannerVariant } from '../components/StatusBanner';
import { Badge, Button, Card, CardHeader, FingerprintBadge, Textarea } from '../components/ui';
import type { TextDecryptResponse, TextEncryptResponse } from '../types/api';
import { formatBytes, getErrorMessage } from '../utils/format';

export function TextCryptoPage() {
  const [plainText, setPlainText] = useState('');
  const [encryptPassphrase, setEncryptPassphrase] = useState('');
  const [encryptErrors, setEncryptErrors] = useState<{ plainText?: string; passphrase?: string }>({});
  const [encryptLoading, setEncryptLoading] = useState(false);
  const [encryptResult, setEncryptResult] = useState<TextEncryptResponse | null>(null);

  const [cipherText, setCipherText] = useState('');
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const [decryptErrors, setDecryptErrors] = useState<{ cipherText?: string; passphrase?: string }>({});
  const [decryptLoading, setDecryptLoading] = useState(false);
  const [decryptResult, setDecryptResult] = useState<TextDecryptResponse | null>(null);

  const [showPassphrases, setShowPassphrases] = useState(false);
  const [copiedField, setCopiedField] = useState<'cipher' | 'plain' | null>(null);
  const [banner, setBanner] = useState<{ variant: BannerVariant; message: string } | null>(null);

  const copyValue = async (text: string, which: 'cipher' | 'plain') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(which);
      toast.success(which === 'cipher' ? 'Copied encrypted CV1 payload' : 'Copied decrypted plain text');
      setTimeout(() => setCopiedField((prev) => (prev === which ? null : prev)), 1800);
    } catch {
      toast.error('Clipboard copy is not permitted in this browser context.');
    }
  };

  const downloadTextArtifact = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    triggerBrowserDownload(blob, filename);
    toast.success(`Downloaded ${filename}`);
  };

  const handleEncrypt = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const nextErrors: { plainText?: string; passphrase?: string } = {};
    if (!plainText.trim()) nextErrors.plainText = 'Enter plain text to encrypt.';
    if (!encryptPassphrase) nextErrors.passphrase = 'Enter an encryption passphrase.';
    setEncryptErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setEncryptLoading(true);
    try {
      const res = await apiClient.encryptText({ plainText, passphrase: encryptPassphrase });
      setEncryptResult(res);
      toast.success(`Encrypted with ${res.algorithm} (${res.keyFingerprint})`);
      setBanner({
        variant: 'success',
        message: `Encrypted with ${res.algorithm} (key fingerprint ${res.keyFingerprint}).`,
      });
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to encrypt text.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      setEncryptLoading(false);
    }
  };

  const handleDecrypt = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setDecryptResult(null);

    const nextErrors: { cipherText?: string; passphrase?: string } = {};
    if (!cipherText.trim()) nextErrors.cipherText = 'Paste an encrypted CV1 payload.';
    if (!decryptPassphrase) nextErrors.passphrase = 'Enter the decryption passphrase.';
    setDecryptErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setDecryptLoading(true);
    try {
      const res = await apiClient.decryptText({
        encryptedText: cipherText.trim(),
        passphrase: decryptPassphrase,
      });
      setDecryptResult(res);
      toast.success(`Decrypted successfully (${res.keyFingerprint})`);
      setBanner({
        variant: 'success',
        message: `Decrypted successfully using key fingerprint ${res.keyFingerprint}.`,
      });
    } catch (err) {
      const msg = getErrorMessage(err, 'Decryption failed.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      setDecryptLoading(false);
    }
  };

  const transferToDecrypt = () => {
    if (!encryptResult) return;
    setCipherText(encryptResult.encryptedText);
    setDecryptPassphrase(encryptPassphrase);
    setDecryptErrors({});
    setDecryptResult(null);
    toast.info('Loaded encrypted CV1 payload into Decryption panel');
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Plain Text Cryptification &amp; Decryption</h1>
          <p>
            Encrypt sensitive text into self-contained <span className="mono">CV1</span> AES-256-GCM envelopes and
            verify decryption with the matching passphrase and key fingerprint.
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
                <Lock size={18} style={{ color: 'var(--accent-cyan)' }} />
                <span>Cryptification (Encrypt)</span>
              </>
            }
            subtitle="Derives a 256-bit key via scrypt without storing your passphrase."
          />

          <form className="form-stack" noValidate onSubmit={handleEncrypt}>
            <Textarea
              id="plain-text-input"
              label="Plain Text Input"
              rightLabel={<span className="field-hint mono">{new Blob([plainText]).size} bytes</span>}
              placeholder="Enter confidential notes, API secrets, or messages to encrypt..."
              value={plainText}
              onChange={(e) => {
                setPlainText(e.target.value);
                if (encryptErrors.plainText) setEncryptErrors((prev) => ({ ...prev, plainText: undefined }));
              }}
              error={encryptErrors.plainText}
            />

            <PassphraseInput
              id="text-encrypt-passphrase"
              label="Encryption Passphrase"
              value={encryptPassphrase}
              onChange={(val) => {
                setEncryptPassphrase(val);
                if (encryptErrors.passphrase) setEncryptErrors((prev) => ({ ...prev, passphrase: undefined }));
              }}
              placeholder="Passphrase for AES-256-GCM key derivation"
              showStrength
              visible={showPassphrases}
              onToggleVisible={() => setShowPassphrases((p) => !p)}
              error={encryptErrors.passphrase}
            />

            <div className="btn-group">
              <Button type="submit" variant="primary" loading={encryptLoading}>
                {!encryptLoading && <KeyRound size={15} />}
                <span>{encryptLoading ? 'Encrypting...' : 'Encrypt Plain Text'}</span>
              </Button>
              {encryptResult && (
                <Button variant="secondary" onClick={transferToDecrypt}>
                  <ArrowRightLeft size={15} />
                  <span>Load into Decrypt</span>
                </Button>
              )}
            </div>
          </form>

          {encryptResult && (
            <div
              className="form-stack"
              style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div className="btn-group">
                  <Badge variant="cyan">{encryptResult.algorithm}</Badge>
                  <FingerprintBadge fingerprint={encryptResult.keyFingerprint} />
                  <span className="field-hint mono">
                    {formatBytes(encryptResult.plainSizeBytes)} → {formatBytes(encryptResult.encryptedSizeBytes)}
                  </span>
                </div>
                <div className="btn-group">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void copyValue(encryptResult.encryptedText, 'cipher')}
                  >
                    {copiedField === 'cipher' ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedField === 'cipher' ? 'Copied' : 'Copy CV1'}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadTextArtifact(encryptResult.encryptedText, 'cipher-vault-payload.cv1')}
                  >
                    <Download size={14} />
                    <span>Download .cv1</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadTextArtifact(encryptResult.encryptedText, 'cipher-vault-encrypted.txt')}
                  >
                    <Download size={14} />
                    <span>.txt</span>
                  </Button>
                </div>
              </div>

              <div className="payload-box" aria-label="Encrypted CV1 payload">
                {encryptResult.encryptedText}
              </div>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title={
              <>
                <Unlock size={18} style={{ color: 'var(--accent-emerald)' }} />
                <span>Decryption</span>
              </>
            }
            subtitle="Paste any CV1 payload and supply the matching passphrase."
          />

          <form className="form-stack" noValidate onSubmit={handleDecrypt}>
            <Textarea
              id="cipher-text-input"
              label="Encrypted CV1 Payload"
              className="mono"
              placeholder="CV1.<salt>.<iv>.<authTag>.<ciphertext>"
              value={cipherText}
              onChange={(e) => {
                setCipherText(e.target.value);
                if (decryptErrors.cipherText) setDecryptErrors((prev) => ({ ...prev, cipherText: undefined }));
              }}
              error={decryptErrors.cipherText}
            />

            <PassphraseInput
              id="text-decrypt-passphrase"
              label="Decryption Passphrase"
              value={decryptPassphrase}
              onChange={(val) => {
                setDecryptPassphrase(val);
                if (decryptErrors.passphrase) setDecryptErrors((prev) => ({ ...prev, passphrase: undefined }));
              }}
              placeholder="Enter passphrase used during encryption"
              visible={showPassphrases}
              onToggleVisible={() => setShowPassphrases((p) => !p)}
              error={decryptErrors.passphrase}
            />

            <div>
              <Button type="submit" variant="emerald" loading={decryptLoading}>
                {!decryptLoading && <Unlock size={15} />}
                <span>{decryptLoading ? 'Decrypting...' : 'Decrypt Payload'}</span>
              </Button>
            </div>
          </form>

          {decryptResult && (
            <div
              className="form-stack"
              style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div className="btn-group">
                  <Badge variant="emerald">{decryptResult.algorithm}</Badge>
                  <FingerprintBadge fingerprint={decryptResult.keyFingerprint} />
                  <span className="field-hint mono">{formatBytes(decryptResult.plainSizeBytes)}</span>
                </div>
                <div className="btn-group">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void copyValue(decryptResult.plainText, 'plain')}
                  >
                    {copiedField === 'plain' ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedField === 'plain' ? 'Copied' : 'Copy Text'}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadTextArtifact(decryptResult.plainText, 'decrypted-text.txt')}
                  >
                    <Download size={14} />
                    <span>Download .txt</span>
                  </Button>
                </div>
              </div>

              <div
                className="payload-box"
                style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
                aria-label="Decrypted plain text"
              >
                {decryptResult.plainText}
              </div>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
