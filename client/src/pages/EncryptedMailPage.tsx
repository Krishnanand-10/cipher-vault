import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Inbox,
  Lock,
  Mail,
  RefreshCw,
  Send,
  Settings2,
  ShieldAlert,
  Unlock,
  X,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { PassphraseInput } from '../components/PassphraseInput';
import { StatusBanner, type BannerVariant } from '../components/StatusBanner';
import type { MailDecryptResponse, MailRecord, SmtpSettings } from '../types/api';
import { formatBytes, formatTimestamp, getErrorMessage } from '../utils/format';

type MailTab = 'inbox' | 'outbox' | 'compose' | 'smtp';

export function EncryptedMailPage() {
  const [tab, setTab] = useState<MailTab>('inbox');
  const [inbox, setInbox] = useState<MailRecord[]>([]);
  const [outbox, setOutbox] = useState<MailRecord[]>([]);
  const [loadingMail, setLoadingMail] = useState(true);

  // Compose state
  const [recipientEmail, setRecipientEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sendPassphrase, setSendPassphrase] = useState('');
  const [sending, setSending] = useState(false);

  // Decrypt modal state
  const [selectedMail, setSelectedMail] = useState<MailRecord | null>(null);
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const [decryptLoading, setDecryptLoading] = useState(false);
  const [decryptedMail, setDecryptedMail] = useState<MailDecryptResponse | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // SMTP settings state
  const [smtpInfo, setSmtpInfo] = useState<SmtpSettings | null>(null);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [smtpFromEmail, setSmtpFromEmail] = useState('');
  const [smtpEnabled, setSmtpEnabled] = useState(false);
  const [smtpSaving, setSmtpSaving] = useState(false);

  const [banner, setBanner] = useState<{ variant: BannerVariant; message: string } | null>(null);

  const loadMailbox = useCallback(async () => {
    setLoadingMail(true);
    try {
      const [inboxRes, outboxRes] = await Promise.all([apiClient.getInbox(), apiClient.getOutbox()]);
      setInbox(inboxRes.messages);
      setOutbox(outboxRes.messages);
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to load encrypted mailbox.') });
    } finally {
      setLoadingMail(false);
    }
  }, []);

  const loadSmtp = useCallback(async () => {
    try {
      const res = await apiClient.getSmtpSettings();
      const s = res.settings;
      setSmtpInfo(s);
      setSmtpHost(s.host);
      setSmtpPort(String(s.port || 587));
      setSmtpSecure(s.secure);
      setSmtpUsername(s.username);
      setSmtpFromEmail(s.fromEmail);
      setSmtpEnabled(s.enabled);
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to load SMTP settings.') });
    }
  }, []);

  useEffect(() => {
    void loadMailbox();
    void loadSmtp();
  }, [loadMailbox, loadSmtp]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    if (!recipientEmail.trim() || !subject.trim() || !body.trim() || !sendPassphrase) {
      setBanner({
        variant: 'error',
        message: 'Recipient email, subject, body, and encryption passphrase are all required.',
      });
      return;
    }

    setSending(true);
    try {
      const res = await apiClient.sendMail({
        recipientEmail: recipientEmail.trim(),
        subject: subject.trim(),
        body,
        passphrase: sendPassphrase,
      });
      const msg = res.message;
      setBanner({
        variant: msg.smtpStatus === 'failed' ? 'info' : 'success',
        message:
          msg.smtpStatus === 'sent'
            ? `Encrypted & sent via local+SMTP to ${msg.recipientEmail} (key ${msg.keyFingerprint}).`
            : msg.smtpStatus === 'failed'
              ? `Saved encrypted in local Outbox/Inbox, but SMTP dispatch failed: ${msg.smtpError ?? 'unknown error'}.`
              : `Encrypted with ${msg.algorithm} (key ${msg.keyFingerprint}) and delivered to local Inbox/Outbox.`,
      });
      setRecipientEmail('');
      setSubject('');
      setBody('');
      setSendPassphrase('');
      await loadMailbox();
      setTab('outbox');
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to encrypt and send email.') });
    } finally {
      setSending(false);
    }
  };

  const openDecryptModal = (mail: MailRecord) => {
    setSelectedMail(mail);
    setDecryptPassphrase('');
    setDecryptedMail(null);
    setModalError(null);
  };

  const handleDecryptMail = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedMail) return;
    setModalError(null);
    setDecryptLoading(true);
    try {
      const res = await apiClient.decryptMail(selectedMail.id, decryptPassphrase);
      setDecryptedMail(res);
    } catch (err) {
      setModalError(getErrorMessage(err, 'Invalid passphrase or corrupted message payload.'));
    } finally {
      setDecryptLoading(false);
    }
  };

  const handleSaveSmtp = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setSmtpSaving(true);
    try {
      const parsedPort = Number(smtpPort) || 587;
      const res = await apiClient.updateSmtpSettings({
        host: smtpHost.trim(),
        port: parsedPort,
        secure: smtpSecure,
        username: smtpUsername.trim(),
        password: smtpPassword ? smtpPassword : undefined,
        fromEmail: smtpFromEmail.trim(),
        enabled: smtpEnabled,
      });
      setSmtpInfo(res.settings);
      setSmtpPassword('');
      setBanner({
        variant: 'success',
        message: 'SMTP transport settings saved. Password is encrypted at rest.',
      });
    } catch (err) {
      setBanner({ variant: 'error', message: getErrorMessage(err, 'Failed to update SMTP settings.') });
    } finally {
      setSmtpSaving(false);
    }
  };

  const activeMessages = tab === 'inbox' ? inbox : outbox;

  const renderMessageTable = (messages: MailRecord[], direction: 'inbox' | 'outbox') => (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{direction === 'inbox' ? 'Encrypted Inbox' : 'Encrypted Outbox'}</h2>
          <p className="card-subtitle">
            Messages remain encrypted at rest as <span className="mono">CV1</span> payloads until decrypted with the shared passphrase.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadMailbox()} disabled={loadingMail}>
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{direction === 'inbox' ? 'From' : 'To'}</th>
              <th>Subject Label</th>
              <th>Delivery / SMTP</th>
              <th>Key Fingerprint</th>
              <th>Size</th>
              <th>Timestamp</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {messages.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-state">
                  {loadingMail
                    ? 'Loading encrypted messages...'
                    : direction === 'inbox'
                      ? 'Your encrypted inbox is empty.'
                      : 'No outbound encrypted messages sent yet.'}
                </td>
              </tr>
            ) : (
              messages.map((msg) => (
                <tr key={msg.id}>
                  <td style={{ fontWeight: 500 }}>
                    {direction === 'inbox' ? msg.senderEmail : msg.recipientEmail}
                  </td>
                  <td>
                    <span className="badge badge-slate">
                      <Lock size={11} />
                      <span>{msg.subjectLabel}</span>
                    </span>
                  </td>
                  <td>
                    <div className="btn-group">
                      <span className="badge badge-cyan">{msg.deliveryMode}</span>
                      <span
                        className={`badge ${
                          msg.smtpStatus === 'sent'
                            ? 'badge-emerald'
                            : msg.smtpStatus === 'failed'
                              ? 'badge-rose'
                              : 'badge-slate'
                        }`}
                        title={msg.smtpError ?? undefined}
                      >
                        smtp:{msg.smtpStatus}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="fingerprint">{msg.keyFingerprint}</span>
                  </td>
                  <td className="mono" style={{ fontSize: 12 }}>
                    {formatBytes(msg.payloadSizeBytes)}
                  </td>
                  <td className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {formatTimestamp(msg.createdAt)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-emerald btn-sm"
                      onClick={() => openDecryptModal(msg)}
                    >
                      <Unlock size={13} />
                      <span>Decrypt</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Encrypted Mail</h1>
          <p>
            Every outbound email is automatically processed through the <span className="mono">CV1</span> encryption
            converter before local storage or optional SMTP dispatch.
          </p>
        </div>

        <div className="tabs" role="tablist" aria-label="Encrypted mail sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'inbox'}
            className={`tab-btn ${tab === 'inbox' ? 'active' : ''}`}
            onClick={() => setTab('inbox')}
          >
            <Inbox size={14} />
            <span>Inbox ({inbox.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'outbox'}
            className={`tab-btn ${tab === 'outbox' ? 'active' : ''}`}
            onClick={() => setTab('outbox')}
          >
            <Mail size={14} />
            <span>Outbox ({outbox.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'compose'}
            className={`tab-btn ${tab === 'compose' ? 'active' : ''}`}
            onClick={() => setTab('compose')}
          >
            <Send size={14} />
            <span>Compose</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'smtp'}
            className={`tab-btn ${tab === 'smtp' ? 'active' : ''}`}
            onClick={() => setTab('smtp')}
          >
            <Settings2 size={14} />
            <span>SMTP Settings</span>
          </button>
        </div>
      </div>

      {banner && (
        <StatusBanner
          variant={banner.variant}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {(tab === 'inbox' || tab === 'outbox') && renderMessageTable(activeMessages, tab)}

      {tab === 'compose' && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Send size={18} style={{ color: 'var(--accent-cyan-hover)' }} />
                <span>Compose Encrypted Email</span>
              </h2>
              <p className="card-subtitle">
                Automatic encryption converter seals both subject and body into a single <span className="mono">CV1</span> envelope. Plaintext is never stored or transmitted.
              </p>
            </div>
            <span className="badge badge-emerald">
              <Lock size={11} />
              <span>Auto-Encrypt Enforced</span>
            </span>
          </div>

          <form className="form-stack" onSubmit={handleSend}>
            <div className="form-row">
              <div className="field">
                <label className="field-label" htmlFor="mail-recipient">
                  Recipient Email
                </label>
                <input
                  id="mail-recipient"
                  type="email"
                  className="input"
                  placeholder="bob@example.com"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="mail-subject">
                  Subject (Encrypted Inside Payload)
                </label>
                <input
                  id="mail-subject"
                  type="text"
                  className="input"
                  placeholder="Q4 Security Audit Report"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="mail-body">
                Message Body
              </label>
              <textarea
                id="mail-body"
                className="textarea"
                placeholder="Write confidential message content..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
              />
            </div>

            <PassphraseInput
              id="mail-passphrase"
              label="Shared Encryption Passphrase"
              value={sendPassphrase}
              onChange={setSendPassphrase}
              placeholder="Recipient needs this passphrase to decrypt"
              hint="Delivered to recipient's in-app Inbox immediately (plus SMTP if enabled in settings)."
            />

            <div>
              <button type="submit" className="btn btn-primary" disabled={sending}>
                <Lock size={15} />
                <span>{sending ? 'Encrypting & Dispatching...' : 'Encrypt & Send Email'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {tab === 'smtp' && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Settings2 size={18} style={{ color: 'var(--accent-cyan-hover)' }} />
                <span>Optional External SMTP Configuration</span>
              </h2>
              <p className="card-subtitle">
                Local Inbox/Outbox works out of the box without SMTP. Enable SMTP only if you also want to transmit the encrypted CV1 envelope externally.
              </p>
            </div>
            {smtpInfo && (
              <span className={`badge ${smtpInfo.enabled ? 'badge-emerald' : 'badge-slate'}`}>
                {smtpInfo.enabled ? 'SMTP Enabled' : 'Local-Only Mode'}
              </span>
            )}
          </div>

          <form className="form-stack" onSubmit={handleSaveSmtp}>
            <div className="form-row">
              <div className="field">
                <label className="field-label" htmlFor="smtp-host">
                  SMTP Host
                </label>
                <input
                  id="smtp-host"
                  type="text"
                  className="input"
                  placeholder="smtp.example.com"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  required={smtpEnabled}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="smtp-port">
                  SMTP Port
                </label>
                <input
                  id="smtp-port"
                  type="number"
                  className="input mono"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  min={1}
                  max={65535}
                  required
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="smtp-from">
                  From Email
                </label>
                <input
                  id="smtp-from"
                  type="email"
                  className="input"
                  placeholder="alice@example.com"
                  value={smtpFromEmail}
                  onChange={(e) => setSmtpFromEmail(e.target.value)}
                  required={smtpEnabled}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label className="field-label" htmlFor="smtp-username">
                  SMTP Username
                </label>
                <input
                  id="smtp-username"
                  type="text"
                  className="input"
                  placeholder="alice@example.com"
                  value={smtpUsername}
                  onChange={(e) => setSmtpUsername(e.target.value)}
                  required={smtpEnabled}
                />
              </div>

              <PassphraseInput
                id="smtp-password"
                label="SMTP Password"
                value={smtpPassword}
                onChange={setSmtpPassword}
                placeholder={smtpInfo?.hasPassword ? 'Saved (leave blank to keep existing)' : 'Enter SMTP password'}
                required={smtpEnabled && !smtpInfo?.hasPassword}
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, paddingTop: 4 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={smtpSecure}
                  onChange={(e) => setSmtpSecure(e.target.checked)}
                />
                <span>Use TLS/SSL (`secure`)</span>
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={smtpEnabled}
                  onChange={(e) => setSmtpEnabled(e.target.checked)}
                />
                <span>Enable external SMTP dispatch on outbound mail</span>
              </label>
            </div>

            {smtpInfo?.updatedAt && (
              <div className="field-hint mono">Last updated: {formatTimestamp(smtpInfo.updatedAt)}</div>
            )}

            <div>
              <button type="submit" className="btn btn-primary" disabled={smtpSaving}>
                <span>{smtpSaving ? 'Saving...' : 'Save SMTP Settings'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {selectedMail && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="mail-decrypt-title">
          <div className="modal-card">
            <div className="card-header">
              <div>
                <h3 id="mail-decrypt-title" className="card-title">
                  Decrypt Encrypted Message
                </h3>
                <p className="card-subtitle">
                  {selectedMail.senderEmail} → {selectedMail.recipientEmail}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedMail(null)}
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>

            <div className="form-stack">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <span className="badge badge-cyan">{selectedMail.algorithm}</span>
                <span className="fingerprint">Key: {selectedMail.keyFingerprint}</span>
                <span className="field-hint mono">{formatTimestamp(selectedMail.createdAt)}</span>
              </div>

              <div>
                <div className="field-label" style={{ marginBottom: 6 }}>
                  Encrypted CV1 Payload
                </div>
                <div className="payload-box" style={{ maxHeight: 100 }}>
                  {selectedMail.encryptedPayload}
                </div>
              </div>

              {selectedMail.smtpError && (
                <div className="banner banner-info">
                  <div className="banner-body">
                    <ShieldAlert size={16} />
                    <span>SMTP Note: {selectedMail.smtpError}</span>
                  </div>
                </div>
              )}

              {modalError && (
                <StatusBanner variant="error" message={modalError} onDismiss={() => setModalError(null)} />
              )}

              <form className="form-stack" onSubmit={handleDecryptMail}>
                <PassphraseInput
                  id="mail-modal-passphrase"
                  label="Decryption Passphrase"
                  value={decryptPassphrase}
                  onChange={setDecryptPassphrase}
                  placeholder="Enter shared passphrase"
                />

                <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setSelectedMail(null)}>
                    Close
                  </button>
                  <button type="submit" className="btn btn-emerald" disabled={decryptLoading}>
                    <Unlock size={14} />
                    <span>{decryptLoading ? 'Decrypting...' : 'Decrypt Message'}</span>
                  </button>
                </div>
              </form>

              {decryptedMail && (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 16,
                    borderTop: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="badge badge-emerald">Decrypted Content</span>
                    <span className="fingerprint">Verified Key: {decryptedMail.keyFingerprint}</span>
                  </div>
                  <div>
                    <div className="field-label">Subject</div>
                    <div style={{ fontWeight: 600, fontSize: 15, marginTop: 2 }}>{decryptedMail.subject}</div>
                  </div>
                  <div>
                    <div className="field-label">Body</div>
                    <div
                      className="payload-box"
                      style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', marginTop: 4 }}
                    >
                      {decryptedMail.body}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
