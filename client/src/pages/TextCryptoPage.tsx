import { FormEvent, useState } from 'react';
import { ArrowRightLeft, Check, Copy, KeyRound, Lock, Unlock } from 'lucide-react';
import { apiClient } from '../api/client';
import { PassphraseInput } from '../components/PassphraseInput';
import { StatusBanner, type BannerVariant } from '../components/StatusBanner';
import type { TextDecryptResponse, TextEncryptResponse } from '../types/api';
import { formatBytes, getErrorMessage } from '../utils/format';

export function TextCryptoPage() {
  const [plainText, setPlainText] = useState('');
  const [encryptPassphrase, setEncryptPassphrase] = useState('');
  const [encryptLoading, setEncryptLoading] = useState(false);
  const [encryptResult, setEncryptResult] = useState<TextEncryptResponse | null>(null);

  const [cipherText, setCipherText] = useState('');
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const [decryptLoading, setDecryptLoading] = useState(false);
  const [decryptResult, setDecryptResult] = useState<TextDecryptResponse | null>(null);

  const [copiedField, setCopiedField] = useState<'cipher' | 'plain' | null>(null);
  const [banner, setBanner] = useState<{ variant: BannerVariant; message: string } | null>(null);

  const copyValue = async (text: string, which: 'cipher' | 'plain') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(which);
      setTimeout(() => setCopiedField((prev) => (prev === which ? null : prev)), 1800);
    } catch {
      setBanner({ variant: 'error', message: 'Clipboard copy is not permitted in this browser context.' });
    }
  };

  const handleEncrypt = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    if (!plainText.trim() || !encryptPassphrase) {
      setBanner({ variant: 'error', message: 'Both plain text and passphrase are required.' });
      return;
    }

    setEncryptLoading(true);
    try {
      const res = await apiClient.encryptText({ plainText, passphrase: encryptPassphrase });
      setEncryptResult(res);
      setBanner({
        variant: 'success',
        message: `Encrypted with ${res.algorithm} (key fingerprint ${res.keyFingerprint}).`,
      });
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to encrypt text.') });
    } finally {
      setEncryptLoading(false);
    }
  };

  const handleDecrypt = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setDecryptResult(null);

    if (!cipherText.trim() || !decryptPassphrase) {
      setBanner({ variant: 'error', message: 'Both encrypted CV1 payload and passphrase are required.' });
      return;
    }

    setDecryptLoading(true);
    try {
      const res = await apiClient.decryptText({
        encryptedText: cipherText.trim(),
        passphrase: decryptPassphrase,
      });
      setDecryptResult(res);
      setBanner({
        variant: 'success',
        message: `Decrypted successfully using key fingerprint ${res.keyFingerprint}.`,
      });
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Decryption failed.') });
    } finally {
      setDecryptLoading(false);
    }
  };

  const transferToDecrypt = () => {
    if (!encryptResult) return;
    setCipherText(encryptResult.encryptedText);
    setDecryptPassphrase(encryptPassphrase);
    setDecryptResult(null);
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
        {/* Encryption Panel */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Lock size={18} style={{ color: 'var(--accent-cyan-hover)' }} />
                <span>Cryptification (Encrypt)</span>
              </h2>
              <p className="card-subtitle">Derives a 256-bit key via scrypt without storing your passphrase.</p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleEncrypt}>
            <div className="field">
              <label className="field-label" htmlFor="plain-text-input">
                <span>Plain Text Input</span>
                <span className="field-hint mono">{new Blob([plainText]).size} bytes</span>
              </label>
              <textarea
                id="plain-text-input"
                className="textarea"
                placeholder="Enter confidential notes, API secrets, or messages to encrypt..."
                value={plainText}
                onChange={(e) => setPlainText(e.target.value)}
                required
              />
            </div>

            <PassphraseInput
              id="text-encrypt-passphrase"
              label="Encryption Passphrase"
              value={encryptPassphrase}
              onChange={setEncryptPassphrase}
              placeholder="Enter passphrase for AES-256-GCM key derivation"
            />

            <div className="btn-group">
              <button type="submit" className="btn btn-primary" disabled={encryptLoading}>
                <KeyRound size={15} />
                <span>{encryptLoading ? 'Encrypting...' : 'Encrypt Plain Text'}</span>
              </button>
              {encryptResult && (
                <button type="button" className="btn btn-secondary" onClick={transferToDecrypt}>
                  <ArrowRightLeft size={15} />
                  <span>Load into Decrypt</span>
                </button>
              )}
            </div>
          </form>

          {encryptResult && (
            <div className="form-stack" style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div className="btn-group">
                  <span className="badge badge-cyan">{encryptResult.algorithm}</span>
                  <span className="fingerprint" title="Key Fingerprint">
                    Key: {encryptResult.keyFingerprint}
                  </span>
                  <span className="field-hint mono">
                    {formatBytes(encryptResult.plainSizeBytes)} → {formatBytes(encryptResult.encryptedSizeBytes)}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void copyValue(encryptResult.encryptedText, 'cipher')}
                >
                  {copiedField === 'cipher' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedField === 'cipher' ? 'Copied' : 'Copy CV1'}</span>
                </button>
              </div>

              <div className="payload-box" aria-label="Encrypted CV1 payload">
                {encryptResult.encryptedText}
              </div>
            </div>
          )}
        </section>

        {/* Decryption Panel */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Unlock size={18} style={{ color: 'var(--accent-emerald)' }} />
                <span>Decryption</span>
              </h2>
              <p className="card-subtitle">Paste any CV1 payload and supply the matching passphrase.</p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleDecrypt}>
            <div className="field">
              <label className="field-label" htmlFor="cipher-text-input">
                <span>Encrypted CV1 Payload</span>
              </label>
              <textarea
                id="cipher-text-input"
                className="textarea mono"
                placeholder="CV1.<salt>.<iv>.<authTag>.<ciphertext>"
                value={cipherText}
                onChange={(e) => setCipherText(e.target.value)}
                required
              />
            </div>

            <PassphraseInput
              id="text-decrypt-passphrase"
              label="Decryption Passphrase"
              value={decryptPassphrase}
              onChange={setDecryptPassphrase}
              placeholder="Enter passphrase used during encryption"
            />

            <button type="submit" className="btn btn-emerald" disabled={decryptLoading}>
              <Unlock size={15} />
              <span>{decryptLoading ? 'Decrypting...' : 'Decrypt Payload'}</span>
            </button>
          </form>

          {decryptResult && (
            <div className="form-stack" style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div className="btn-group">
                  <span className="badge badge-emerald">{decryptResult.algorithm}</span>
                  <span className="fingerprint">Key: {decryptResult.keyFingerprint}</span>
                  <span className="field-hint mono">{formatBytes(decryptResult.plainSizeBytes)}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void copyValue(decryptResult.plainText, 'plain')}
                >
                  {copiedField === 'plain' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedField === 'plain' ? 'Copied' : 'Copy Text'}</span>
                </button>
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
        </section>
      </div>
    </>
  );
}
