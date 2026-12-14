# Spec Delta

## Purpose

Records detailed audit logs for every encryption and decryption operation across text, files, email, and Excel exports, and provides operational summary reports tracking counts and breakdowns.

## ADDED Requirements

### Requirement: Comprehensive cryptography audit logging
The system SHALL record an immutable audit log entry for every encryption and decryption attempt across text, file, mail, and Excel operations, capturing user, operation, source type, filename or artifact label, size, algorithm, key fingerprint, status, and timestamp.

#### Scenario: Audit entry created on file encryption
- **WHEN** a user encrypts a file or Excel workbook
- **THEN** the system persists an audit entry containing the user identifier, `encrypt` operation, source type (`file` or `excel`), filename, byte size, algorithm, key fingerprint, `success` status, and UTC timestamp

#### Scenario: Audit entry created on failed decryption
- **WHEN** a user attempts decryption with an invalid passphrase or corrupted payload
- **THEN** the system persists an audit entry with `decrypt` operation, `failed` status, and timestamp without recording any secret passphrase

### Requirement: Audit log querying and filtering
The system SHALL allow authenticated users to query and filter audit log entries by operation, source type, status, and date range, returning paginated details including user and artifact metadata.

#### Scenario: Filter audit logs by operation and source type
- **WHEN** an authenticated user queries audit logs filtered by operation `encrypt` and source type `file`
- **THEN** the system returns matching audit log entries ordered newest first with pagination metadata

### Requirement: Encryption and decryption summary reports
The system SHALL generate reports summarizing total encryptions and decryptions carried out, broken down by operation, source type, calendar date, and user.

#### Scenario: Generate aggregate cryptography report
- **WHEN** an authenticated user requests the cryptography summary report with optional date range filters
- **THEN** the system returns total encryption count, total decryption count, success/failure totals, breakdowns by source type and date, and per-user operation counts
