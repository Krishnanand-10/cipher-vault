# Proposal

## Why

Teams and individual users routinely need to protect sensitive plain text, documents, database exports, and email communications using a unified, auditable workflow rather than ad-hoc tools. Cipher Vault provides a greenfield full-stack web application implementing the KT_Encryption-DecryptionTool specification with authenticated access, AES-256-GCM cryptography, RDBMS-to-Excel export protection, encrypted email dispatch, and end-to-end audit reporting.

## What Changes

- Introduce a new full-stack web application (`server/` backend and `client/` frontend) backed by SQLite.
- Add registered user authentication (registration, login, authenticated sessions).
- Add plain text encryption ("Cryptification") and decryption with user-supplied passphrases.
- Add authenticated file upload, encryption, encrypted storage/retrieval, and decryption/download.
- Add encrypted email composition and dispatch where all outbound mail passes through the encryption converter before dispatch, backed by an in-app Outbox/Inbox with optional SMTP transport settings and recipient decryption.
- Add RDBMS table inspection and export to `.xlsx`, automatic encryption of generated `.xlsx` workbooks, and decryption back to downloadable `.xlsx` files, seeded with sample RDBMS tables.
- Add persistent audit logging and operational reporting tracking encryption and decryption counts, file/artifact metadata, timestamps, users, algorithms, key fingerprints, and statuses.

## Capabilities

### New Capabilities
- `user-auth`: User registration, password-based login, token authentication, and identity context for protected operations.
- `text-cryptography`: Plain text encryption ("Cryptification") and decryption back to plain text using a user-provided key/passphrase.
- `file-vault`: Authenticated file upload, file encryption, encrypted artifact listing, and file decryption/download.
- `encrypted-mail`: Outbound email encryption converter, in-app encrypted mail Outbox/Inbox, optional SMTP dispatch, and recipient decryption view.
- `rdbms-excel-crypto`: RDBMS table querying (with seeded sample tables), conversion to `.xlsx`, encryption of the generated workbook, and decryption to downloadable `.xlsx`.
- `audit-reports`: Audit log recording for all file and data encryption/decryption operations and summary reports by operation, source type, date, and user.

### Modified Capabilities
<!-- None: greenfield application with no existing capabilities. -->

## Impact

- **Backend (`server/`)**: New Node.js/TypeScript Express API on port 3001, SQLite database schema and seed data, AES-256-GCM crypto service, multipart file storage, `.xlsx` generator/parser, mail service with optional SMTP, and audit/reporting endpoints.
- **Frontend (`client/`)**: New React + TypeScript + Vite SPA on port 5173 with authenticated workspace views for Text Crypto, File Vault, Encrypted Mail, RDBMS-to-Excel, and Audit & Reports.
- **Configuration**: Root `.gitignore` and OpenSpec project configuration.
