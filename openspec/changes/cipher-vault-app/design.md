# Design

## Context

Cipher Vault is a greenfield full-stack web application implementing the KT_Encryption-DecryptionTool requirements (see `proposal.md` and `specs/*/spec.md`). The repository starts with only OpenSpec scaffolding; `server/` and `client/` will be built in parallel against the directory layout, SQLite schema, and REST API contract defined below.

## Goals / Non-Goals

**Goals:**
- Provide an unambiguous shared contract (`server/` vs `client/` layout, SQLite DDL, and REST/multipart API shapes) so backend and frontend implementation proceed concurrently without file collisions.
- Use Node.js built-in `crypto` (AES-256-GCM + `scryptSync`) for authenticated encryption across text, files, email, and Excel workbooks.
- Work out of the box locally with SQLite persistence (including seeded RDBMS sample tables and an in-app encrypted mail Inbox/Outbox) without requiring external services or SMTP credentials.
- Record an audit trail for every encryption and decryption attempt (success or failure) and power aggregate operational reports.

**Non-Goals:**
- Asymmetric/PGP key-exchange PKI management (all operations use user-supplied passphrases with AES-256-GCM symmetric derivation).
- Multi-node distributed blob storage (encrypted artifacts are stored on local disk under `server/storage/`).
- Real-time WebSocket push notifications (UI fetches Inbox/Outbox/Reports via REST).

## Decisions

### 1. Runtime, Ports, and Monorepo Layout
- **Backend**: Node.js + TypeScript + Express + `better-sqlite3` listening on `PORT=3001`.
- **Frontend**: React 18 + TypeScript + Vite listening on port `5173`, configured with a Vite dev proxy forwarding `/api` to `http://localhost:3001`.
- **Rationale**: Keeping `server/` and `client/` as independent packages with separate `package.json` and `tsconfig.json` avoids root workspace tooling overhead and ensures clean ownership boundaries for parallel implementation.
- **Alternative considered**: Fastify backend or Next.js monolith. Express + Vite SPA gives the simplest separation for `multipart/form-data` streaming and parallel frontend/backend work.

### 2. Cryptographic Envelope & Key Derivation
- **Algorithm**: `AES-256-GCM` (`aes-256-gcm`).
- **Key derivation**: `crypto.scryptSync(passphrase, salt, 32, { N: 16384, r: 8, p: 1 })` with a fresh 16-byte random `salt` and 12-byte random `iv` per encryption operation.
- **Key fingerprint**: First 16 hex characters of `SHA-256(saltHex + ':' + derivedKeyHex)`. This identifies matching keys in audit logs without ever storing the passphrase or raw key.
- **String envelope (Text & Mail)**: `CV1.<salt_b64url>.<iv_b64url>.<authTag_b64url>.<ciphertext_b64url>`. For encrypted email, the converter encrypts a JSON string `{"subject":"...","body":"..."}` into a single `CV1...` payload stored in `encrypted_payload` (and sent as the body if SMTP is enabled), while storing a non-sensitive masked preview subject (`"[Encrypted Message]"`) in metadata so plaintext subjects never leak.
- **Binary envelope (Files & `.xlsx`)**: `Buffer.concat([Buffer.from('CVF1', 'ascii'), salt(16), iv(12), authTag(16), ciphertext])`. Binary framing avoids 33% base64 size inflation for file uploads/downloads and allows immediate magic-header validation (`CVF1`) during uploaded-file decryption.
- **Alternative considered**: Storing encrypted files as JSON envelopes. Binary `CVF1` framing handles arbitrary file sizes cleanly.

### 3. Authentication & Password Storage
- **Password hashing**: `crypto.scryptSync(password, saltHex, 64)` stored as `<saltHex>:<hashHex>` in `users.password_hash`.
- **Session tokens**: Stateless JWT (`HS256`, 24h expiry) passed via `Authorization: Bearer <token>`.
- **Dev secret**: Configured via `JWT_SECRET` env var (falling back to a deterministic dev-only default with a startup warning if unset).

### 4. In-App Encrypted Mail + Optional SMTP
- Every call to `POST /api/mail/send` passes `{ subject, body }` through the encryption converter **before** inserting into `encrypted_mails` or invoking `nodemailer`.
- In-app delivery works locally out of the box: `GET /api/mail/outbox` filters by `sender_id = currentUser.id`; `GET /api/mail/inbox` filters by `LOWER(recipient_email) = LOWER(currentUser.email)`.
- If the sender has configured `smtp_settings` with `enabled = 1`, the server attempts SMTP transmission of the encrypted `CV1...` payload and sets `delivery_mode = 'local+smtp'` and `smtp_status = 'sent' | 'failed'` (storing any SMTP error in `smtp_error`, while still preserving the local encrypted record). If SMTP is not configured/enabled, `delivery_mode = 'local'` and `smtp_status = 'skipped'`.

### 5. RDBMS-to-Excel Conversion & Protection
- **Library**: `exceljs` in `server/` to generate `.xlsx` workbooks from SQLite table rows.
- **Allowed tables**: Restricted explicitly to non-system domain/sample tables (`employees`, `financial_transactions`, `inventory_items`), preventing exposure of `users`, `smtp_settings`, `audit_logs`, `encrypted_files`, or `encrypted_mails`.
- **Storage**: Exported encrypted `.xlsx` artifacts are stored in `encrypted_files` with `source_type = 'excel'` and `source_table = <tableName>`, and written to `server/storage/<uuid>.xlsx.enc`. Decryption streams the restored `.xlsx` with `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.

---

## Exact Directory Layout

Backend worker owns `server/**`; frontend worker owns `client/**`. Neither worker edits `openspec/**`.

```text
cipher-vault/
├── .gitignore
├── openspec/
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   ├── data/                          # gitignored runtime SQLite DB (cipher-vault.db)
│   ├── storage/                       # gitignored encrypted file artifacts (*.enc)
│   └── src/
│       ├── index.ts                   # Server entrypoint (boots DB + listens on PORT 3001)
│       ├── app.ts                     # Express app wiring, CORS, JSON, error handler, routes
│       ├── config.ts                  # Env config (PORT, JWT_SECRET, DB_PATH, STORAGE_DIR)
│       ├── types.ts                   # Shared backend TypeScript interfaces
│       ├── db/
│       │   ├── connection.ts          # better-sqlite3 singleton + pragma WAL/foreign_keys
│       │   ├── schema.ts              # CREATE TABLE DDL execution
│       │   └── seed.ts                # Idempotent seed for sample RDBMS tables (+ optional demo user)
│       ├── crypto/
│       │   └── cipher.ts              # AES-256-GCM CV1 string & CVF1 binary encrypt/decrypt + keyFingerprint
│       ├── middleware/
│       │   ├── auth.ts                # JWT verification -> req.user ({ id, email, displayName })
│       │   └── errorHandler.ts        # Standardized { error: { code, message, details? } } JSON handler
│       ├── services/
│       │   ├── auditService.ts        # recordAudit() + queryAuditLogs() + getSummaryReport()
│       │   ├── mailService.ts         # Encryption-before-dispatch + optional nodemailer SMTP
│       │   └── rdbmsExcelService.ts   # Table allowlist, preview query, ExcelJS .xlsx generation
│       └── routes/
│           ├── authRoutes.ts          # /api/auth/*
│           ├── textCryptoRoutes.ts    # /api/crypto/text/*
│           ├── fileVaultRoutes.ts     # /api/files/*
│           ├── mailRoutes.ts          # /api/mail/*
│           ├── rdbmsExcelRoutes.ts    # /api/rdbms/*
│           └── reportRoutes.ts        # /api/audit/* and /api/reports/*
└── client/
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.node.json
    ├── vite.config.ts                 # Port 5173 + proxy '/api' -> 'http://localhost:3001'
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx                    # Router + AuthGuard + Layout shell
        ├── index.css                  # Design tokens, dark/security vault theme, layout styles
        ├── types/
        │   └── api.ts                 # TypeScript types matching REST API contract verbatim
        ├── api/
        │   └── client.ts              # Typed fetch wrapper (Bearer header, JSON & Blob downloads)
        ├── context/
        │   └── AuthContext.tsx        # Auth state, token persistence (localStorage), login/register/logout
        ├── components/
        │   ├── Layout.tsx             # Sidebar navigation + top bar with current user & logout
        │   ├── StatusBanner.tsx       # Reusable error/success/info alert component
        │   └── PassphraseInput.tsx    # Masked passphrase input with show/hide toggle
        └── pages/
            ├── AuthPage.tsx           # Login & Registration tabs
            ├── DashboardPage.tsx      # Overview metrics + quick navigation cards
            ├── TextCryptoPage.tsx     # Plain text Cryptification & Decryption workbench
            ├── FileVaultPage.tsx      # Upload+Encrypt, Vault table, Encrypted/Decrypted download, Upload-Decrypt
            ├── EncryptedMailPage.tsx  # Inbox, Outbox, Compose (auto-encrypted), Decrypt modal/drawer, SMTP settings
            ├── RdbmsExcelPage.tsx     # Sample RDBMS table selector, row preview, Export+Encrypt, Decrypt to .xlsx
            └── ReportsPage.tsx        # Summary totals, breakdown charts/tables, filterable Audit Log table
```

---

## Exact SQLite Schema

All timestamps are ISO-8601 UTC strings (`TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`).

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS encrypted_files (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  stored_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  original_size_bytes INTEGER NOT NULL,
  encrypted_size_bytes INTEGER NOT NULL,
  algorithm TEXT NOT NULL DEFAULT 'AES-256-GCM',
  key_fingerprint TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('file', 'excel')),
  source_table TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS encrypted_mails (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  subject_label TEXT NOT NULL DEFAULT '[Encrypted Message]',
  encrypted_payload TEXT NOT NULL,
  algorithm TEXT NOT NULL DEFAULT 'AES-256-GCM',
  key_fingerprint TEXT NOT NULL,
  payload_size_bytes INTEGER NOT NULL,
  delivery_mode TEXT NOT NULL CHECK (delivery_mode IN ('local', 'local+smtp')),
  smtp_status TEXT NOT NULL CHECK (smtp_status IN ('skipped', 'sent', 'failed')),
  smtp_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS smtp_settings (
  user_id TEXT PRIMARY KEY,
  host TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 587,
  secure INTEGER NOT NULL DEFAULT 0,
  username TEXT NOT NULL,
  encrypted_password TEXT NOT NULL,
  from_email TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_email TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('encrypt', 'decrypt')),
  source_type TEXT NOT NULL CHECK (source_type IN ('text', 'file', 'mail', 'excel')),
  artifact_name TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  algorithm TEXT NOT NULL DEFAULT 'AES-256-GCM',
  key_fingerprint TEXT,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_encrypted_files_user ON encrypted_files(user_id, source_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_encrypted_mails_sender ON encrypted_mails(sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_encrypted_mails_recipient ON encrypted_mails(recipient_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_filters ON audit_logs(operation, source_type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id, created_at DESC);

-- Seeded sample RDBMS tables for RDBMS -> Excel -> Encrypt workflow
CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  department TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT NOT NULL,
  salary_usd INTEGER NOT NULL,
  hired_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS financial_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tx_ref TEXT NOT NULL UNIQUE,
  account_name TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL,
  tx_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE,
  item_name TEXT NOT NULL,
  warehouse TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price_usd REAL NOT NULL,
  updated_at TEXT NOT NULL
);
```

Seed script (`server/src/db/seed.ts`) inserts at least 6 realistic rows per sample table (`employees`, `financial_transactions`, `inventory_items`) idempotently (`INSERT OR IGNORE`) on startup.

---

## Exact REST API Contract

### Conventions
- **Base URL**: `/api`
- **Auth Header**: `Authorization: Bearer <token>` (required on all routes except `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`).
- **Error Response Shape** (for 4xx/5xx JSON responses):
  ```json
  {
    "error": {
      "code": "STRING_ERROR_CODE",
      "message": "Human-readable message",
      "details": {}
    }
  }
  ```
- Standard error codes: `VALIDATION_ERROR` (400), `INVALID_CREDENTIALS` (401), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `EMAIL_EXISTS` (409), `DECRYPTION_FAILED` (400), `INTERNAL_ERROR` (500).

### 1. Health
- `GET /api/health` (public)
  - Response `200`: `{ "status": "ok", "timestamp": "2026-..." }`

### 2. Authentication (`/api/auth`)
- `POST /api/auth/register` (public)
  - Request JSON: `{ "email": string, "displayName": string, "password": string }` (password min 8 chars)
  - Response `201`:
    ```json
    {
      "token": "jwt...",
      "user": { "id": "uuid", "email": "alice@example.com", "displayName": "Alice", "createdAt": "2026-..." }
    }
    ```
- `POST /api/auth/login` (public)
  - Request JSON: `{ "email": string, "password": string }`
  - Response `200`: `{ "token": "jwt...", "user": { "id": string, "email": string, "displayName": string, "createdAt": string } }`
- `GET /api/auth/me` (auth)
  - Response `200`: `{ "user": { "id": string, "email": string, "displayName": string, "createdAt": string } }`

### 3. Plain Text Cryptography (`/api/crypto/text`)
- `POST /api/crypto/text/encrypt` (auth)
  - Request JSON: `{ "plainText": string, "passphrase": string }` (both non-empty)
  - Response `200`:
    ```json
    {
      "encryptedText": "CV1.<salt>.<iv>.<tag>.<ct>",
      "algorithm": "AES-256-GCM",
      "keyFingerprint": "a1b2c3d4e5f60718",
      "plainSizeBytes": 42,
      "encryptedSizeBytes": 120
    }
    ```
- `POST /api/crypto/text/decrypt` (auth)
  - Request JSON: `{ "encryptedText": string, "passphrase": string }`
  - Response `200`:
    ```json
    {
      "plainText": "original secret text",
      "algorithm": "AES-256-GCM",
      "keyFingerprint": "a1b2c3d4e5f60718",
      "plainSizeBytes": 20
    }
    ```
  - Error `400`: `{ "error": { "code": "DECRYPTION_FAILED", "message": "Invalid passphrase or corrupted ciphertext" } }`

### 4. File Vault (`/api/files`)
- `GET /api/files` (auth)
  - Optional query: `?sourceType=file|excel` (defaults to returning `file` items, or `all` if `?sourceType=all`)
  - Response `200`:
    ```json
    {
      "files": [
        {
          "id": "uuid",
          "originalFilename": "report.pdf",
          "mimeType": "application/pdf",
          "originalSizeBytes": 10240,
          "encryptedSizeBytes": 10288,
          "algorithm": "AES-256-GCM",
          "keyFingerprint": "a1b2c3d4e5f60718",
          "sourceType": "file",
          "sourceTable": null,
          "createdAt": "2026-..."
        }
      ]
    }
    ```
- `POST /api/files/encrypt` (auth, `multipart/form-data`)
  - Form fields:
    - `file`: binary file upload (required, max 25 MB)
    - `passphrase`: string (required, non-empty)
  - Response `201`: `{ "file": { ...FileRecord } }`
- `GET /api/files/:id/encrypted` (auth)
  - Streams encrypted `.enc` file bytes (`CVF1...`).
  - Response `200`: `Content-Type: application/octet-stream`, `Content-Disposition: attachment; filename="<originalFilename>.enc"`
- `POST /api/files/:id/decrypt` (auth)
  - Request JSON: `{ "passphrase": string }`
  - Response `200`: binary stream of restored file with:
    - `Content-Type`: `<original mimeType>`
    - `Content-Disposition`: `attachment; filename="<originalFilename>"`
    - `X-Original-Filename`: `<originalFilename>`
- `POST /api/files/decrypt-upload` (auth, `multipart/form-data`)
  - Form fields:
    - `file`: encrypted `.enc` file upload (required)
    - `passphrase`: string (required)
  - Response `200`: binary stream of restored file (`Content-Type: application/octet-stream`, `Content-Disposition: attachment; filename="<stripped .enc name>"`, `X-Original-Filename: "<stripped .enc name>"`)
- `DELETE /api/files/:id` (auth)
  - Response `200`: `{ "deleted": true, "id": "uuid" }`

### 5. Encrypted Mail (`/api/mail`)
- `GET /api/mail/inbox` (auth)
  - Response `200`: `{ "messages": [ MailRecord ] }`
- `GET /api/mail/outbox` (auth)
  - Response `200`: `{ "messages": [ MailRecord ] }`
  - Where `MailRecord` is:
    ```json
    {
      "id": "uuid",
      "senderId": "uuid",
      "senderEmail": "alice@example.com",
      "recipientEmail": "bob@example.com",
      "subjectLabel": "[Encrypted Message]",
      "encryptedPayload": "CV1.<salt>.<iv>.<tag>.<ct>",
      "algorithm": "AES-256-GCM",
      "keyFingerprint": "a1b2c3d4e5f60718",
      "payloadSizeBytes": 240,
      "deliveryMode": "local",
      "smtpStatus": "skipped",
      "smtpError": null,
      "createdAt": "2026-..."
    }
    ```
- `POST /api/mail/send` (auth)
  - Request JSON: `{ "recipientEmail": string, "subject": string, "body": string, "passphrase": string }`
  - Behavior: Encrypts `JSON.stringify({ subject, body })` into `CV1...` before persisting and before optional SMTP dispatch.
  - Response `201`: `{ "message": MailRecord }`
- `POST /api/mail/:id/decrypt` (auth; allowed if user is `senderId` or `recipientEmail === currentUser.email`)
  - Request JSON: `{ "passphrase": string }`
  - Response `200`: `{ "id": "uuid", "subject": "Decrypted subject", "body": "Decrypted body", "keyFingerprint": "a1b2c3d4e5f60718" }`
- `GET /api/mail/smtp-settings` (auth)
  - Response `200`:
    ```json
    {
      "settings": {
        "configured": true,
        "host": "smtp.example.com",
        "port": 587,
        "secure": false,
        "username": "alice@example.com",
        "fromEmail": "alice@example.com",
        "enabled": false,
        "hasPassword": true,
        "updatedAt": "2026-..."
      }
    }
    ```
    (When not yet configured: `{ "settings": { "configured": false, "host": "", "port": 587, "secure": false, "username": "", "fromEmail": "", "enabled": false, "hasPassword": false, "updatedAt": null } }`)
- `PUT /api/mail/smtp-settings` (auth)
  - Request JSON: `{ "host": string, "port": number, "secure": boolean, "username": string, "password"?: string, "fromEmail": string, "enabled": boolean }`
  - Response `200`: `{ "settings": { ...same masked shape without plaintext password } }`

### 6. RDBMS to Excel Encryption & Decryption (`/api/rdbms`)
- `GET /api/rdbms/tables` (auth)
  - Response `200`:
    ```json
    {
      "tables": [
        { "name": "employees", "rowCount": 6, "columns": ["id", "employee_code", "full_name", "department", "role", "email", "salary_usd", "hired_date"] },
        { "name": "financial_transactions", "rowCount": 6, "columns": [...] },
        { "name": "inventory_items", "rowCount": 6, "columns": [...] }
      ]
    }
    ```
- `GET /api/rdbms/tables/:tableName/preview` (auth)
  - Optional query: `?limit=50` (clamped 1..200)
  - Response `200`: `{ "tableName": "employees", "columns": string[], "rows": Array<Record<string, unknown>>, "totalRows": number }`
- `POST /api/rdbms/tables/:tableName/export-encrypt` (auth)
  - Request JSON: `{ "passphrase": string, "filenamePrefix"?: string }`
  - Behavior: Queries all rows from `:tableName`, writes `.xlsx` workbook in memory via `exceljs`, encrypts `.xlsx` buffer (`CVF1`), saves `<uuid>.xlsx.enc` to `server/storage/`, inserts row in `encrypted_files` with `source_type = 'excel'` and `source_table = tableName`, records audit log.
  - Response `201`: `{ "file": { ...FileRecord with sourceType: "excel", sourceTable: tableName } }`
- `GET /api/rdbms/exports` (auth)
  - Response `200`: `{ "exports": [ FileRecord ] }` (filtered to `user_id = currentUser.id AND source_type = 'excel'`)
- `POST /api/rdbms/exports/:id/decrypt` (auth)
  - Request JSON: `{ "passphrase": string }`
  - Response `200`: binary stream of restored `.xlsx`:
    - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
    - `Content-Disposition: attachment; filename="<originalFilename>"`
    - `X-Original-Filename: "<originalFilename>"`
- `POST /api/rdbms/decrypt-upload` (auth, `multipart/form-data`)
  - Form fields:
    - `file`: encrypted `.xlsx.enc` file upload (required)
    - `passphrase`: string (required)
  - Response `200`: binary stream of restored `.xlsx` with `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` and `Content-Disposition: attachment; filename="<restored>.xlsx"`.

### 7. Audit Logs & Reports (`/api/audit`, `/api/reports`)
- `GET /api/audit/logs` (auth)
  - Query params: `?operation=encrypt|decrypt&sourceType=text|file|mail|excel&status=success|failed&from=YYYY-MM-DD&to=YYYY-MM-DD&scope=mine|all&page=1&pageSize=25`
  - Default `scope`: `all` (shows system-wide audit visibility for registered users; `mine` filters to `currentUser.id`).
  - Response `200`:
    ```json
    {
      "logs": [
        {
          "id": "uuid",
          "userId": "uuid",
          "userEmail": "alice@example.com",
          "operation": "encrypt",
          "sourceType": "excel",
          "artifactName": "employees_2026-12-14.xlsx",
          "sizeBytes": 5120,
          "algorithm": "AES-256-GCM",
          "keyFingerprint": "a1b2c3d4e5f60718",
          "status": "success",
          "errorMessage": null,
          "createdAt": "2026-..."
        }
      ],
      "pagination": { "page": 1, "pageSize": 25, "total": 12, "totalPages": 1 }
    }
    ```
- `GET /api/reports/summary` (auth)
  - Query params: `?from=YYYY-MM-DD&to=YYYY-MM-DD&scope=mine|all`
  - Response `200`:
    ```json
    {
      "totals": {
        "totalOperations": 24,
        "encryptions": 14,
        "decryptions": 10,
        "succeeded": 22,
        "failed": 2,
        "totalBytesProcessed": 1048576
      },
      "bySourceType": [
        { "sourceType": "text", "encryptions": 4, "decryptions": 3, "total": 7 },
        { "sourceType": "file", "encryptions": 5, "decryptions": 4, "total": 9 },
        { "sourceType": "mail", "encryptions": 3, "decryptions": 2, "total": 5 },
        { "sourceType": "excel", "encryptions": 2, "decryptions": 1, "total": 3 }
      ],
      "byDate": [
        { "date": "2026-12-14", "encryptions": 14, "decryptions": 10, "total": 24 }
      ],
      "byUser": [
        { "userId": "uuid", "userEmail": "alice@example.com", "encryptions": 14, "decryptions": 10, "total": 24 }
      ]
    }
    ```

---

## Risks / Trade-offs

- **Passphrase strength & recovery**: Because user encryption passphrases are never stored on the server, forgotten passphrases cannot be recovered. → Mitigation: Clearly communicate this in UI copy and surface key fingerprints so users can verify which key encrypted an artifact.
- **Synchronous `scryptSync` CPU cost**: High scrypt parameters on large numbers of concurrent requests could block the Node.js event loop. → Mitigation: Use `N=16384, r=8, p=1` (fast interactive latency ~20–40ms) or async `crypto.scrypt`, keeping the event loop responsive while maintaining strong KDF resistance.
- **SMTP password at rest**: Storing optional user SMTP credentials in SQLite requires a server-side encryption key (`SMTP_SECRET` / derived from `JWT_SECRET`). → Mitigation: Encrypt `smtp_settings.encrypted_password` using AES-256-GCM with a server secret and never return the password in `GET /api/mail/smtp-settings`.
- **File upload size limits**: Large uploads in memory could pressure RAM. → Mitigation: Enforce a 25 MB upload limit via `multer` and stream decrypted/encrypted buffers cleanly.
