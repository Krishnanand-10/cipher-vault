# Tasks

## 1. Backend Scaffolding, Database Schema & Crypto Core (`server/`)

- [x] 1.1 Initialize `server/package.json`, `server/tsconfig.json`, and `server/src/config.ts` with Express, `better-sqlite3`, `jsonwebtoken`, `multer`, `exceljs`, `nodemailer`, and `tsx` dependencies; verify `npm install` and TypeScript compilation (`npx tsc --noEmit`) succeed.
- [x] 1.2 Implement SQLite connection (`server/src/db/connection.ts`), schema DDL (`server/src/db/schema.ts`), and idempotent sample RDBMS seed (`server/src/db/seed.ts`) for `employees`, `financial_transactions`, and `inventory_items`; verify tables and seeded rows exist on fresh DB initialization.
- [x] 1.3 Implement AES-256-GCM cryptography utilities (`server/src/crypto/cipher.ts`) for `CV1` string envelopes, `CVF1` binary envelopes, key fingerprints, and password hashing, plus unit tests verifying round-trip encryption/decryption and rejection of wrong passphrases or tampered payloads.

## 2. Authentication, Audit Service & Text Cryptography (`server/`)

- [x] 2.1 Implement JWT auth middleware (`server/src/middleware/auth.ts`), error handler (`server/src/middleware/errorHandler.ts`), and `/api/auth/register`, `/api/auth/login`, `/api/auth/me` routes (`server/src/routes/authRoutes.ts`); verify API tests cover registration, duplicate email 409, login, and protected route 401 enforcement.
- [x] 2.2 Implement `server/src/services/auditService.ts` and `/api/audit/logs` + `/api/reports/summary` routes (`server/src/routes/reportRoutes.ts`); verify API tests confirm filtering by operation/sourceType/status/date and accurate totals/breakdowns.
- [x] 2.3 Implement `/api/crypto/text/encrypt` and `/api/crypto/text/decrypt` routes (`server/src/routes/textCryptoRoutes.ts`) with audit logging; verify API tests confirm plaintext round-trip, wrong-passphrase failure, and audit log creation.

## 3. File Vault, Encrypted Mail & RDBMS-to-Excel Services (`server/`)

- [x] 3.1 Implement `/api/files` routes (`server/src/routes/fileVaultRoutes.ts`) supporting `POST /api/files/encrypt` (`file`, `passphrase`), `GET /api/files`, `GET /api/files/:id/encrypted`, `POST /api/files/:id/decrypt`, `POST /api/files/decrypt-upload`, and `DELETE /api/files/:id`; verify tests confirm binary round-trip downloads, wrong-passphrase rejection, and audit logging.
- [x] 3.2 Implement `server/src/services/mailService.ts` and `/api/mail` routes (`server/src/routes/mailRoutes.ts`) ensuring outbound email passes through the `CV1` encryption converter before persistence/dispatch, supporting local Inbox/Outbox, optional encrypted SMTP settings, and `POST /api/mail/:id/decrypt`; verify API tests cover local send, Inbox/Outbox listing, recipient decryption, and SMTP masked settings.
- [x] 3.3 Implement `server/src/services/rdbmsExcelService.ts` and `/api/rdbms` routes (`server/src/routes/rdbmsExcelRoutes.ts`) for allowlisted table listing, preview, `.xlsx` export+encrypt (`CVF1`), and decryption back to downloadable `.xlsx` via stored ID or uploaded `.xlsx.enc`; verify API tests confirm exported decrypted buffers parse as valid `.xlsx` workbooks with expected rows and audit entries.

## 4. Frontend Application Shell, Auth & Text/File Views (`client/`)

- [x] 4.1 Initialize `client/package.json`, `client/tsconfig.json`, `client/vite.config.ts` (port 5173 with `/api` proxy to `http://localhost:3001`), `client/index.html`, and shared types/API client (`client/src/types/api.ts`, `client/src/api/client.ts`); verify `npm install` and `npm run build` succeed.
- [x] 4.2 Implement `AuthContext.tsx`, `AuthPage.tsx` (Login/Register), `Layout.tsx`, `DashboardPage.tsx`, and shared `StatusBanner.tsx` / `PassphraseInput.tsx`; verify unauthenticated visitors are gated to login/register and authenticated users reach the dashboard.
- [x] 4.3 Implement `TextCryptoPage.tsx` (Cryptification encrypt & decrypt workbench with copyable `CV1` payload and key fingerprint display) and `FileVaultPage.tsx` (multipart upload+encrypt, vault file list, `.enc` download, stored-file decrypt download, and upload-`.enc`-decrypt download); verify TypeScript build and interactive round-trip flows against the backend.

## 5. Frontend Encrypted Mail, RDBMS-to-Excel & Reports Views (`client/`)

- [x] 5.1 Implement `EncryptedMailPage.tsx` with Compose (auto-encrypted outbound dispatch), Inbox and Outbox lists, inline/modal recipient decryption view, and optional SMTP settings panel; verify TypeScript build and end-to-end send/receive/decrypt flow.
- [x] 5.2 Implement `RdbmsExcelPage.tsx` with RDBMS table selector (`employees`, `financial_transactions`, `inventory_items`), row preview table, Export & Encrypt `.xlsx` action, stored encrypted Excel list, and Decrypt-to-`.xlsx` download (both stored and uploaded `.xlsx.enc`); verify `.xlsx` download completes cleanly.
- [x] 5.3 Implement `ReportsPage.tsx` displaying summary KPIs (total encryptions, total decryptions, success/failure counts), breakdowns by source type, date, and user, and a filterable Audit Logs table (filename/artifact, operation, source type, size, key fingerprint, status, timestamp); verify totals update after crypto operations.

## 6. End-to-End Verification

- [x] 6.1 Run backend unit/API test suite (`cd server && npm test`), backend build (`cd server && npm run build`), and frontend production build (`cd client && npm run build`) and verify all checks exit 0.
- [x] 6.2 Boot backend (`:3001`) and frontend (`:5173`) together and smoke-test all 10 KT_Encryption-DecryptionTool workflows (register/login, text encrypt/decrypt, file upload encrypt/decrypt, encrypted mail send/receive/decrypt, RDBMS-to-`.xlsx` encrypt/decrypt, and audit/summary reports).
