# Spec Delta

## Purpose

Enables authenticated users to encrypt plain text ("Cryptification") with a user-supplied passphrase and decrypt encrypted payloads back into the original plain text.

## ADDED Requirements

### Requirement: Plain text encryption
The system SHALL encrypt user-provided plain text using authenticated symmetric encryption derived from the user-supplied passphrase, producing a self-contained encrypted payload without persisting the passphrase.

#### Scenario: Successful text encryption
- **WHEN** an authenticated user submits non-empty plain text and a non-empty passphrase
- **THEN** the system returns the encrypted payload, algorithm identifier, and key fingerprint, and records an encryption audit entry

#### Scenario: Empty plain text or passphrase rejected
- **WHEN** an authenticated user submits an empty plain text string or empty passphrase for encryption
- **THEN** the system rejects the request with a validation error and does not emit an encrypted payload

### Requirement: Encrypted text decryption
The system SHALL decrypt a valid encrypted text payload back to the exact original plain text when supplied with the matching passphrase.

#### Scenario: Successful text decryption
- **WHEN** an authenticated user submits a valid encrypted payload and the matching passphrase
- **THEN** the system returns the exact original plain text and records a successful decryption audit entry

#### Scenario: Wrong passphrase or tampered payload
- **WHEN** an authenticated user submits an incorrect passphrase or modified ciphertext
- **THEN** the system rejects decryption with an error message, records a failed decryption audit entry, and does not return partial plaintext
