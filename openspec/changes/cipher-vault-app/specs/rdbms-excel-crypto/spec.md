# Spec Delta

## Purpose

Enables authenticated users to inspect seeded and application RDBMS tables, convert query results into `.xlsx` workbooks, encrypt those workbooks, and decrypt encrypted Excel artifacts back into downloadable `.xlsx` files.

## ADDED Requirements

### Requirement: RDBMS table discovery and preview
The system SHALL expose available non-sensitive RDBMS tables (including pre-seeded sample tables) and allow authenticated users to preview table columns and rows prior to export.

#### Scenario: List and preview seeded RDBMS tables
- **WHEN** an authenticated user requests available RDBMS tables and selects a seeded sample table
- **THEN** the system returns the table list, column definitions, and sample rows for preview

#### Scenario: Disallowed or unknown table rejected
- **WHEN** an authenticated user requests a table name that does not exist or is restricted system/auth metadata
- **THEN** the system rejects the request with a not-found or forbidden error

### Requirement: RDBMS export to encrypted Excel workbook
The system SHALL fetch rows from a selected RDBMS table, generate an `.xlsx` workbook, encrypt the workbook bytes using the user-supplied passphrase, and store the encrypted Excel artifact for retrieval.

#### Scenario: Export and encrypt RDBMS table
- **WHEN** an authenticated user triggers export-and-encrypt for an allowed RDBMS table with a non-empty passphrase
- **THEN** the system generates a valid `.xlsx` workbook containing the table headers and rows, encrypts it, stores the encrypted artifact, returns the metadata record, and logs an encryption audit event

### Requirement: Encrypted Excel decryption and download
The system SHALL decrypt an encrypted Excel artifact (from stored exports or uploaded encrypted artifact) using the matching passphrase and deliver the restored `.xlsx` file for storage or download.

#### Scenario: Decrypt stored encrypted Excel to .xlsx download
- **WHEN** an authenticated user submits the matching passphrase for a stored encrypted Excel export they own
- **THEN** the system decrypts the artifact, streams a valid `.xlsx` workbook with Excel content headers, and logs a successful decryption audit event

#### Scenario: Decrypt uploaded encrypted Excel artifact
- **WHEN** an authenticated user uploads an encrypted Excel artifact with the matching passphrase
- **THEN** the system decrypts and streams the restored `.xlsx` file and logs a successful decryption audit event

#### Scenario: Decryption with wrong passphrase fails
- **WHEN** an authenticated user supplies an incorrect passphrase for an encrypted Excel artifact
- **THEN** the system rejects the request with an error, logs a failed decryption audit event, and returns no workbook data
