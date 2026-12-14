import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Inbox,
  Lock,
  Mail,
  MailOpen,
  RefreshCw,
  Send,
  Settings2,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '../api/client';
import { PassphraseInput } from '../components/PassphraseInput';
import { StatusBanner, type BannerVariant } from '../components/StatusBanner';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  FingerprintBadge,
  Input,
  Textarea,
} from '../components/ui';
import type { MailDecryptResponse, MailRecord, SmtpSettings } from '../types/api';
import { formatBytes, formatTimestamp, getErrorMessage } from '../utils/format';

type MailTab = 'inbox' | 'outbox' | 'compose' | 'smtp';

interface ComposeErrors {
  recipientEmail?: string;
  subject?: string;
  body?: string;
  passphrase?: string;
}

interface SmtpErrors {
  host?: string;
  port?: string;
  fromEmail?: string;
  username?: string;
  password?: string;
}

export function EncryptedMailPage() {
  const [tab, setTab] = useState<MailTab>('inbox');
  const [inbox, setInbox] = useState<MailRecord[]>([]);
  const [outbox, setOutbox] = useState<MailRecord[]>([]);
  const [loadingMail, setLoadingMail] = useState(true);

  // Split-pane selection + inline decrypt state
  const [selectedMail, setSelectedMail] = useState<MailRecord | null>(null);
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const [decryptPassError, setDecryptPassError] = useState<string | undefined>(undefined);
  const [decryptLoading, setDecryptLoading] = useState(false);
  const [decryptedMail, setDecryptedMail] = useState<MailDecryptResponse | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);

  // Compose state
  const [recipientEmail, setRecipientEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sendPassphrase, setSendPassphrase] = useState('');
  const [composeErrors, setComposeErrors] = useState<ComposeErrors>({});
  const [sending, setSending] = useState(false);

  // SMTP settings state
  const [smtpInfo, setSmtpInfo] = useState<SmtpSettings | null>(null);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [smtpFromEmail, setSmtpFromEmail] = useState('');
  const [smtpEnabled, setSmtpEnabled] = useState(false);
  const [smtpErrors, setSmtpErrors] = useState<SmtpErrors>({});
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

  // Keep selected message aligned with active inbox/outbox tab
  useEffect(() => {
    if (tab !== 'inbox' && tab !== 'outbox') return;
    const list = tab === 'inbox' ? inbox : outbox;
    if (list.length === 0) {
      setSelectedMail(null);
      setDecryptedMail(null);
      return;
    }
    if (!selectedMail || !list.some((m) => m.id === selectedMail.id)) {
      setSelectedMail(list[0]);
      setDecryptedMail(null);
      setDecryptPassphrase('');
      setDecryptPassError(undefined);
    }
  }, [inbox, outbox, selectedMail, tab]);

  const selectMessage = (mail: MailRecord) => {
    setSelectedMail(mail);
    setDecryptedMail(null);
    setDecryptPassphrase('');
    setDecryptPassError(undefined);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const next: ComposeErrors = {};
    if (!recipientEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
      next.recipientEmail = 'Enter a valid recipient email address.';
    }
    if (!subject.trim()) next.subject = 'Subject is required (sealed inside CV1 payload).';
    if (!body.trim()) next.body = 'Message body cannot be empty.';
    if (!sendPassphrase) next.passphrase = 'Enter a shared encryption passphrase.';
    setComposeErrors(next);
    if (Object.keys(next).length > 0) return;

    setSending(true);
    try {
      const res = await apiClient.sendMail({
        recipientEmail: recipientEmail.trim(),
        subject: subject.trim(),
        body,
        passphrase: sendPassphrase,
      });
      const msg = res.message;
      const summaryMsg =
        msg.smtpStatus === 'sent'
          ? `Encrypted & sent via local+SMTP to ${msg.recipientEmail} (key ${msg.keyFingerprint}).`
          : msg.smtpStatus === 'failed'
            ? `Saved encrypted in local Outbox/Inbox, but SMTP dispatch failed: ${msg.smtpError ?? 'unknown error'}.`
            : `Encrypted with ${msg.algorithm} (key ${msg.keyFingerprint}) and delivered to local Inbox/Outbox.`;
      setBanner({ variant: msg.smtpStatus === 'failed' ? 'info' : 'success', message: summaryMsg });
      toast.success(`Encrypted email sent to ${msg.recipientEmail}`);
      setRecipientEmail('');
      setSubject('');
      setBody('');
      setSendPassphrase('');
      await loadMailbox();
      setTab('outbox');
      setSelectedMail(msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to encrypt and send email.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      setSending(false);
    }
  };

  const handleDecryptMail = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedMail) return;
    if (!decryptPassphrase) {
      setDecryptPassError('Enter the shared passphrase to decrypt this message.');
      return;
    }
    setDecryptPassError(undefined);
    setDecryptLoading(true);
    try {
      const res = await apiClient.decryptMail(selectedMail.id, decryptPassphrase);
      setDecryptedMail(res);
      toast.success(`Decrypted message (${res.keyFingerprint})`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid passphrase or corrupted message payload.');
      setDecryptPassError(msg);
      toast.error(msg);
    } finally {
      setDecryptLoading(false);
    }
  };

  const handleSaveSmtp = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const parsedPort = Number(smtpPort);
    const next: SmtpErrors = {};
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      next.port = 'Port must be between 1 and 65535.';
    }
    if (smtpEnabled) {
      if (!smtpHost.trim()) next.host = 'SMTP host is required when enabled.';
      if (!smtpFromEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(smtpFromEmail.trim())) {
        next.fromEmail = 'Valid From Email is required when enabled.';
      }
      if (!smtpUsername.trim()) next.username = 'SMTP username is required when enabled.';
      if (!smtpPassword && !smtpInfo?.hasPassword) next.password = 'SMTP password is required.';
    }
    setSmtpErrors(next);
    if (Object.keys(next).length > 0) return;

    setSmtpSaving(true);
    try {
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
      setBanner({ variant: 'success', message: 'SMTP transport settings saved. Password is encrypted at rest.' });
      toast.success('SMTP transport settings saved');
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to update SMTP settings.');
      setBanner({ variant: 'error', message: msg });
      toast.error(msg);
    } finally {
      setSmtpSaving(false);
    }
  };

  const copyPayload = async (payload: string) => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedPayload(true);
      toast.success('Copied encrypted CV1 payload');
      setTimeout(() => setCopiedPayload(false), 1800);
    } catch {
      toast.error('Clipboard copy failed');
    }
  };

  const activeMessages = tab === 'inbox' ? inbox : outbox;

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

      {(tab === 'inbox' || tab === 'outbox') && (
        <div className="mail-split">
          <Card>
            <CardHeader
              title={tab === 'inbox' ? 'Encrypted Inbox' : 'Encrypted Outbox'}
              subtitle={`${activeMessages.length} sealed messages`}
              actions={
                <Button variant="secondary" size="sm" loading={loadingMail} onClick={() => void loadMailbox()}>
                  <RefreshCw size={13} />
                  <span>Refresh</span>
                </Button>
              }
            />

            {activeMessages.length === 0 ? (
              <EmptyState
                icon={<Mail size={20} />}
                title={tab === 'inbox' ? 'Inbox is empty' : 'Outbox is empty'}
                description={
                  tab === 'inbox'
                    ? 'Encrypted messages sent to your account email will appear here.'
                    : 'Compose an encrypted email to see sealed outbound dispatches.'
                }
                action={
                  <Button variant="primary" size="sm" onClick={() => setTab('compose')}>
                    <Send size={13} />
                    <span>Compose Encrypted Mail</span>
                  </Button>
                }
              />
            ) : (
              <div className="mail-list" role="listbox" aria-label={`${tab} messages`}>
                {activeMessages.map((msg) => {
                  const isSelected = selectedMail?.id === msg.id;
                  return (
                    <button
                      key={msg.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`mail-list-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => selectMessage(msg)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 600, fontSize: 13 }}>
                          {tab === 'inbox' ? msg.senderEmail : msg.recipientEmail}
                        </span>
                        <Badge variant="slate">
                          <Lock size={10} />
                          <span>{msg.subjectLabel}</span>
                        </Badge>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        <Badge variant="cyan">{msg.deliveryMode}</Badge>
                        <Badge
                          variant={
                            msg.smtpStatus === 'sent'
                              ? 'emerald'
                              : msg.smtpStatus === 'failed'
                                ? 'rose'
                                : 'slate'
                          }
                        >
                          smtp:{msg.smtpStatus}
                        </Badge>
                        <span className="field-hint mono" style={{ fontSize: 11, marginLeft: 'auto' }}>
                          {formatBytes(msg.payloadSizeBytes)}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }} className="mono">
                        {formatTimestamp(msg.createdAt)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            {!selectedMail ? (
              <EmptyState
                icon={<MailOpen size={20} />}
                title="Select a message to inspect or decrypt"
                description="Choose any sealed message from the list on the left to inspect its CV1 payload and decrypt its subject and body."
              />
            ) : (
              <div className="form-stack">
                <CardHeader
                  title={
                    <>
                      <Unlock size={18} style={{ color: 'var(--accent-emerald)' }} />
                      <span>Message Inspector &amp; Decrypt</span>
                    </>
                  }
                  subtitle={`${selectedMail.senderEmail} → ${selectedMail.recipientEmail}`}
                  actions={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void copyPayload(selectedMail.encryptedPayload)}
                    >
                      {copiedPayload ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedPayload ? 'Copied' : 'Copy CV1'}</span>
                    </Button>
                  }
                />

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <Badge variant="cyan">{selectedMail.algorithm}</Badge>
                  <FingerprintBadge fingerprint={selectedMail.keyFingerprint} />
                  <span className="field-hint mono">{formatTimestamp(selectedMail.createdAt)}</span>
                </div>

                {selectedMail.smtpError && (
                  <div className="banner banner-info">
                    <div className="banner-body">
                      <ShieldAlert size={16} />
                      <span>SMTP Note: {selectedMail.smtpError}</span>
                    </div>
                  </div>
                )}

                <div>
                  <div className="field-label" style={{ marginBottom: 6 }}>
                    Encrypted CV1 Payload
                  </div>
                  <div className="payload-box" style={{ maxHeight: 110 }}>
                    {selectedMail.encryptedPayload}
                  </div>
                </div>

                <form className="form-stack" noValidate onSubmit={handleDecryptMail}>
                  <PassphraseInput
                    id="mail-detail-passphrase"
                    label="Decryption Passphrase"
                    value={decryptPassphrase}
                    onChange={(val) => {
                      setDecryptPassphrase(val);
                      if (decryptPassError) setDecryptPassError(undefined);
                    }}
                    placeholder="Enter shared passphrase"
                    error={decryptPassError}
                  />

                  <div>
                    <Button type="submit" variant="emerald" loading={decryptLoading}>
                      {!decryptLoading && <Unlock size={14} />}
                      <span>{decryptLoading ? 'Decrypting...' : 'Decrypt Message'}</span>
                    </Button>
                  </div>
                </form>

                {decryptedMail && (
                  <div
                    style={{
                      marginTop: 4,
                      paddingTop: 16,
                      borderTop: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Badge variant="emerald">Decrypted Content</Badge>
                      <FingerprintBadge fingerprint={decryptedMail.keyFingerprint} />
                    </div>
                    <div>
                      <div className="field-label">Subject</div>
                      <div style={{ fontWeight: 600, fontSize: 15, marginTop: 2 }}>{decryptedMail.subject}</div>
                    </div>
                    <div>
                      <div className="field-label">Body</div>
                      <div
                        className="payload-box"
                        style={{
                          color: 'var(--text-primary)',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                          marginTop: 4,
                        }}
                      >
                        {decryptedMail.body}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'compose' && (
        <Card>
          <CardHeader
            title={
              <>
                <Send size={18} style={{ color: 'var(--accent-cyan)' }} />
                <span>Compose Encrypted Email</span>
              </>
            }
            subtitle={
              <>
                Automatic encryption converter seals both subject and body into a single{' '}
                <span className="mono">CV1</span> envelope. Plaintext is never stored or transmitted.
              </>
            }
            actions={
              <Badge variant="emerald">
                <Lock size={11} />
                <span>Auto-Encrypt Enforced</span>
              </Badge>
            }
          />

          <form className="form-stack" noValidate onSubmit={handleSend}>
            <div className="form-row">
              <Input
                id="mail-recipient"
                type="email"
                label="Recipient Email"
                placeholder="bob@example.com"
                value={recipientEmail}
                onChange={(e) => {
                  setRecipientEmail(e.target.value);
                  if (composeErrors.recipientEmail) setComposeErrors((p) => ({ ...p, recipientEmail: undefined }));
                }}
                error={composeErrors.recipientEmail}
              />

              <Input
                id="mail-subject"
                type="text"
                label="Subject (Encrypted Inside Payload)"
                placeholder="Q4 Security Audit Report"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (composeErrors.subject) setComposeErrors((p) => ({ ...p, subject: undefined }));
                }}
                error={composeErrors.subject}
              />
            </div>

            <Textarea
              id="mail-body"
              label="Message Body"
              placeholder="Write confidential message content..."
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (composeErrors.body) setComposeErrors((p) => ({ ...p, body: undefined }));
              }}
              error={composeErrors.body}
            />

            <PassphraseInput
              id="mail-passphrase"
              label="Shared Encryption Passphrase"
              value={sendPassphrase}
              onChange={(val) => {
                setSendPassphrase(val);
                if (composeErrors.passphrase) setComposeErrors((p) => ({ ...p, passphrase: undefined }));
              }}
              placeholder="Recipient needs this passphrase to decrypt"
              hint="Delivered to recipient's in-app Inbox immediately (plus SMTP if enabled in settings)."
              showStrength
              error={composeErrors.passphrase}
            />

            <div>
              <Button type="submit" variant="primary" loading={sending}>
                {!sending && <Lock size={15} />}
                <span>{sending ? 'Encrypting & Dispatching...' : 'Encrypt & Send Email'}</span>
              </Button>
            </div>
          </form>
        </Card>
      )}

      {tab === 'smtp' && (
        <Card>
          <CardHeader
            title={
              <>
                <Settings2 size={18} style={{ color: 'var(--accent-cyan)' }} />
                <span>Optional External SMTP Configuration</span>
              </>
            }
            subtitle="Local Inbox/Outbox works out of the box without SMTP. Enable SMTP only if you also want to transmit the encrypted CV1 envelope externally."
            actions={
              smtpInfo && (
                <Badge variant={smtpInfo.enabled ? 'emerald' : 'slate'}>
                  {smtpInfo.enabled ? 'SMTP Enabled' : 'Local-Only Mode'}
                </Badge>
              )
            }
          />

          <form className="form-stack" noValidate onSubmit={handleSaveSmtp}>
            <div className="form-row">
              <Input
                id="smtp-host"
                type="text"
                label="SMTP Host"
                placeholder="smtp.example.com"
                value={smtpHost}
                onChange={(e) => {
                  setSmtpHost(e.target.value);
                  if (smtpErrors.host) setSmtpErrors((p) => ({ ...p, host: undefined }));
                }}
                error={smtpErrors.host}
              />

              <Input
                id="smtp-port"
                type="number"
                label="SMTP Port"
                className="mono"
                value={smtpPort}
                onChange={(e) => {
                  setSmtpPort(e.target.value);
                  if (smtpErrors.port) setSmtpErrors((p) => ({ ...p, port: undefined }));
                }}
                error={smtpErrors.port}
              />

              <Input
                id="smtp-from"
                type="email"
                label="From Email"
                placeholder="alice@example.com"
                value={smtpFromEmail}
                onChange={(e) => {
                  setSmtpFromEmail(e.target.value);
                  if (smtpErrors.fromEmail) setSmtpErrors((p) => ({ ...p, fromEmail: undefined }));
                }}
                error={smtpErrors.fromEmail}
              />
            </div>

            <div className="form-row">
              <Input
                id="smtp-username"
                type="text"
                label="SMTP Username"
                placeholder="alice@example.com"
                value={smtpUsername}
                onChange={(e) => {
                  setSmtpUsername(e.target.value);
                  if (smtpErrors.username) setSmtpErrors((p) => ({ ...p, username: undefined }));
                }}
                error={smtpErrors.username}
              />

              <PassphraseInput
                id="smtp-password"
                label="SMTP Password"
                value={smtpPassword}
                onChange={(val) => {
                  setSmtpPassword(val);
                  if (smtpErrors.password) setSmtpErrors((p) => ({ ...p, password: undefined }));
                }}
                placeholder={smtpInfo?.hasPassword ? 'Saved (leave blank to keep existing)' : 'Enter SMTP password'}
                error={smtpErrors.password}
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, paddingTop: 4 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={smtpSecure}
                  onChange={(e) => setSmtpSecure(e.target.checked)}
                />
                <span>Use TLS/SSL (secure)</span>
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
              <Button type="submit" variant="primary" loading={smtpSaving}>
                <span>{smtpSaving ? 'Saving...' : 'Save SMTP Settings'}</span>
              </Button>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}
