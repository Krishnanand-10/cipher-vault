# Spec Delta

## Purpose

Ensures all outbound emails pass through an encryption converter before dispatch, persists encrypted messages in an in-app Outbox and Inbox with optional SMTP delivery, and enables recipients to decrypt received mail.

## ADDED Requirements

### Requirement: Mandatory outbound email encryption
The system SHALL pass every outbound email subject and body through the encryption converter using the sender-supplied passphrase before persistence or transport dispatch, never storing or sending plaintext email bodies.

#### Scenario: Send encrypted email to in-app recipient
- **WHEN** an authenticated user composes an email with recipient email, subject, body, and passphrase
- **THEN** the system encrypts the email payload before dispatch, stores the encrypted message in the Outbox and recipient Inbox, returns the dispatch record, and logs an encryption audit event

#### Scenario: Plaintext dispatch blocked
- **WHEN** an email send request omits the encryption passphrase or provides an empty body
- **THEN** the system rejects the request with a validation error and dispatches no message

### Requirement: Encrypted Inbox and Outbox retrieval
The system SHALL provide authenticated users access to their sent encrypted messages in the Outbox and received encrypted messages in the Inbox without auto-decrypting message bodies.

#### Scenario: User views Inbox and Outbox
- **WHEN** an authenticated user requests their Inbox or Outbox messages
- **THEN** the system returns message summaries containing sender, recipient, encrypted payload envelope, key fingerprint, delivery mode, status, and timestamp

### Requirement: Optional SMTP transport configuration
The system SHALL support optional user-configured SMTP settings to transmit the encrypted email payload externally while continuing to persist the encrypted message locally when SMTP is unconfigured.

#### Scenario: Outbox works locally without SMTP
- **WHEN** a user sends an encrypted email without configured SMTP settings
- **THEN** the system persists the encrypted message in the in-app Outbox/Inbox and marks delivery status as local-only

#### Scenario: External SMTP dispatch sends encrypted payload
- **WHEN** a user has valid SMTP settings configured and sends an encrypted email
- **THEN** the system transmits only the encrypted payload envelope via SMTP, records the SMTP status on the message, and retains the encrypted copy in the Outbox

### Requirement: Recipient email decryption view
The system SHALL allow an authenticated sender or recipient of an encrypted message to decrypt the message subject and body by supplying the matching passphrase.

#### Scenario: Successful email decryption
- **WHEN** an authorized user submits the matching passphrase for an encrypted message
- **THEN** the system returns the decrypted subject and body and logs a successful decryption audit event

#### Scenario: Wrong passphrase on email decryption
- **WHEN** an authorized user submits an incorrect passphrase for an encrypted message
- **THEN** the system rejects decryption with an error and logs a failed decryption audit event
