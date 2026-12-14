# Spec Delta

## Purpose

Provides user registration, password-based authentication, and protected session identity so that only registered users can access encryption, file vault, mail, RDBMS export, and reporting features.

## ADDED Requirements

### Requirement: User registration
The system SHALL allow a new user to register by supplying a unique email address, a display name, and a password meeting minimum strength criteria, and SHALL reject duplicate email registrations.

#### Scenario: Successful registration
- **WHEN** an unregistered user submits a valid email, non-empty display name, and password of at least 8 characters
- **THEN** the system creates the user account, stores a salted password hash, and returns an authenticated session token and user profile

#### Scenario: Duplicate email rejected
- **WHEN** a registration request uses an email address already registered in the system
- **THEN** the system rejects the request with a conflict error and does not overwrite the existing account

#### Scenario: Invalid registration input rejected
- **WHEN** a registration request omits required fields or supplies a password shorter than 8 characters
- **THEN** the system rejects the request with a validation error detailing the invalid field

### Requirement: User login
The system SHALL authenticate a registered user by verifying their email and password and issuing an access token for subsequent API requests.

#### Scenario: Successful login
- **WHEN** a registered user submits matching email and password credentials
- **THEN** the system returns a bearer access token and the authenticated user profile without exposing the password hash

#### Scenario: Invalid credentials rejected
- **WHEN** a user submits an unknown email or an incorrect password
- **THEN** the system rejects the request with an unauthorized error

### Requirement: Authenticated identity enforcement
The system SHALL require a valid bearer access token for all protected endpoints and SHALL expose the current user's identity from that token.

#### Scenario: Protected endpoint without token
- **WHEN** an unauthenticated client requests a protected resource without a valid bearer token
- **THEN** the system rejects the request with an unauthorized status

#### Scenario: Current user lookup
- **WHEN** an authenticated client requests its profile with a valid bearer token
- **THEN** the system returns the user's id, email, display name, and creation timestamp
