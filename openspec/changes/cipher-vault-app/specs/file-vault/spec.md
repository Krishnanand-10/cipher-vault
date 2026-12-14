# Spec Delta

## Purpose

Allows registered users to upload files, encrypt them with a user passphrase into the vault, list stored encrypted files, and decrypt and download them with the matching passphrase.

## ADDED Requirements

### Requirement: File upload and encryption
The system SHALL allow an authenticated user to upload a file with a passphrase, encrypt the file contents, store the encrypted artifact, and record file metadata without storing the plaintext file or passphrase.

#### Scenario: Successful file encryption
- **WHEN** an authenticated user uploads a file alongside a non-empty passphrase
- **THEN** the system encrypts the file contents, persists the encrypted artifact and metadata, returns the vault item record, and logs an encryption audit event

#### Scenario: Missing file or passphrase rejected
- **WHEN** an authenticated user submits a file encryption request without a file or without a passphrase
- **THEN** the system rejects the request with a validation error and stores no artifact

### Requirement: Encrypted vault file listing and download
The system SHALL list encrypted files belonging to the authenticated user and allow downloading the encrypted file artifact in its encrypted form.

#### Scenario: User lists own encrypted files
- **WHEN** an authenticated user requests their encrypted vault files
- **THEN** the system returns metadata for files owned by that user, including original filename, MIME type, size, key fingerprint, and creation timestamp

#### Scenario: Encrypted artifact download
- **WHEN** an authenticated user requests the encrypted download of a vault file they own
- **THEN** the system streams the encrypted artifact with an appropriate attachment filename

### Requirement: Encrypted file decryption and download
The system SHALL allow an authenticated user to decrypt either a stored vault file or an uploaded encrypted file artifact using the matching passphrase and download the restored original file.

#### Scenario: Successful decryption of stored vault file
- **WHEN** an authenticated user provides the matching passphrase for a stored vault file they own
- **THEN** the system decrypts the file, streams the original bytes with the original filename and content type, and records a successful decryption audit event

#### Scenario: Successful decryption of uploaded encrypted artifact
- **WHEN** an authenticated user uploads an encrypted file artifact with the matching passphrase
- **THEN** the system decrypts the uploaded artifact, streams the restored plaintext file, and records a successful decryption audit event

#### Scenario: Decryption with wrong passphrase fails
- **WHEN** an authenticated user provides an incorrect passphrase when decrypting a file
- **THEN** the system rejects the request with an unauthorized or bad-request decryption error, logs a failed decryption audit event, and returns no file contents
