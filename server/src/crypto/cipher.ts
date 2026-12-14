import crypto from 'crypto';

export const ALGORITHM = 'AES-256-GCM';
const CIPHER_NAME = 'aes-256-gcm';
const SCRYPT_PARAMS: crypto.ScryptOptions = { N: 16384, r: 8, p: 1 };
const KEY_LEN = 32;
const SALT_LEN = 16;
const IV_LEN = 12;
const AUTH_TAG_LEN = 16;
const CV1_PREFIX = 'CV1';
const CVF1_MAGIC = Buffer.from('CVF1', 'ascii');
const CVF1_HEADER_LEN = CVF1_MAGIC.length + SALT_LEN + IV_LEN + AUTH_TAG_LEN; // 48 bytes

export class DecryptionError extends Error {
  constructor(message = 'Invalid passphrase or corrupted ciphertext') {
    super(message);
    this.name = 'DecryptionError';
  }
}

export function deriveKey(passphrase: string, salt: Buffer): Buffer {
  return crypto.scryptSync(passphrase, salt, KEY_LEN, SCRYPT_PARAMS);
}

/**
 * First 16 hex characters of SHA-256(saltHex + ':' + derivedKeyHex).
 */
export function computeKeyFingerprint(salt: Buffer, derivedKey: Buffer): string {
  return crypto
    .createHash('sha256')
    .update(`${salt.toString('hex')}:${derivedKey.toString('hex')}`)
    .digest('hex')
    .slice(0, 16);
}

export interface TextEncryptResult {
  encryptedText: string;
  algorithm: typeof ALGORITHM;
  keyFingerprint: string;
  plainSizeBytes: number;
  encryptedSizeBytes: number;
}

export interface TextDecryptResult {
  plainText: string;
  algorithm: typeof ALGORITHM;
  keyFingerprint: string;
  plainSizeBytes: number;
}

export interface BufferEncryptResult {
  encryptedBuffer: Buffer;
  algorithm: typeof ALGORITHM;
  keyFingerprint: string;
  originalSizeBytes: number;
  encryptedSizeBytes: number;
}

export interface BufferDecryptResult {
  plainBuffer: Buffer;
  algorithm: typeof ALGORITHM;
  keyFingerprint: string;
  plainSizeBytes: number;
}

function aesGcmEncrypt(plainBuffer: Buffer, passphrase: string): {
  salt: Buffer;
  iv: Buffer;
  authTag: Buffer;
  ciphertext: Buffer;
  keyFingerprint: string;
} {
  if (!passphrase) {
    throw new Error('Passphrase must not be empty');
  }
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const key = deriveKey(passphrase, salt);
  const keyFingerprint = computeKeyFingerprint(salt, key);

  const cipher = crypto.createCipheriv(CIPHER_NAME, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return { salt, iv, authTag, ciphertext, keyFingerprint };
}

function aesGcmDecrypt(
  salt: Buffer,
  iv: Buffer,
  authTag: Buffer,
  ciphertext: Buffer,
  passphrase: string
): { plainBuffer: Buffer; keyFingerprint: string } {
  if (!passphrase) {
    throw new DecryptionError('Passphrase must not be empty');
  }
  if (salt.length !== SALT_LEN || iv.length !== IV_LEN || authTag.length !== AUTH_TAG_LEN) {
    throw new DecryptionError('Malformed encrypted payload header');
  }
  const key = deriveKey(passphrase, salt);
  const keyFingerprint = computeKeyFingerprint(salt, key);

  try {
    const decipher = crypto.createDecipheriv(CIPHER_NAME, key, iv);
    decipher.setAuthTag(authTag);
    const plainBuffer = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return { plainBuffer, keyFingerprint };
  } catch {
    throw new DecryptionError('Invalid passphrase or corrupted ciphertext');
  }
}

/**
 * Encrypts UTF-8 text into CV1.<salt_b64url>.<iv_b64url>.<authTag_b64url>.<ciphertext_b64url>
 */
export function encryptText(plainText: string, passphrase: string): TextEncryptResult {
  const plainBuffer = Buffer.from(plainText, 'utf8');
  const { salt, iv, authTag, ciphertext, keyFingerprint } = aesGcmEncrypt(plainBuffer, passphrase);

  const encryptedText = [
    CV1_PREFIX,
    salt.toString('base64url'),
    iv.toString('base64url'),
    authTag.toString('base64url'),
    ciphertext.toString('base64url'),
  ].join('.');

  return {
    encryptedText,
    algorithm: ALGORITHM,
    keyFingerprint,
    plainSizeBytes: plainBuffer.length,
    encryptedSizeBytes: Buffer.byteLength(encryptedText, 'utf8'),
  };
}

/**
 * Decrypts a CV1 string envelope back to UTF-8 text.
 */
export function decryptText(encryptedText: string, passphrase: string): TextDecryptResult {
  const trimmed = encryptedText.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 5 || parts[0] !== CV1_PREFIX) {
    throw new DecryptionError('Invalid CV1 encrypted payload format');
  }

  const salt = Buffer.from(parts[1], 'base64url');
  const iv = Buffer.from(parts[2], 'base64url');
  const authTag = Buffer.from(parts[3], 'base64url');
  const ciphertext = Buffer.from(parts[4], 'base64url');

  const { plainBuffer, keyFingerprint } = aesGcmDecrypt(salt, iv, authTag, ciphertext, passphrase);
  return {
    plainText: plainBuffer.toString('utf8'),
    algorithm: ALGORITHM,
    keyFingerprint,
    plainSizeBytes: plainBuffer.length,
  };
}

/**
 * Encrypts a binary buffer into CVF1 + salt(16) + iv(12) + authTag(16) + ciphertext.
 */
export function encryptBuffer(plainBuffer: Buffer, passphrase: string): BufferEncryptResult {
  const { salt, iv, authTag, ciphertext, keyFingerprint } = aesGcmEncrypt(plainBuffer, passphrase);
  const encryptedBuffer = Buffer.concat([CVF1_MAGIC, salt, iv, authTag, ciphertext]);

  return {
    encryptedBuffer,
    algorithm: ALGORITHM,
    keyFingerprint,
    originalSizeBytes: plainBuffer.length,
    encryptedSizeBytes: encryptedBuffer.length,
  };
}

/**
 * Decrypts a CVF1 binary envelope back to the original Buffer.
 */
export function decryptBuffer(encryptedBuffer: Buffer, passphrase: string): BufferDecryptResult {
  if (!Buffer.isBuffer(encryptedBuffer) || encryptedBuffer.length < CVF1_HEADER_LEN) {
    throw new DecryptionError('Invalid CVF1 encrypted file format');
  }
  const magic = encryptedBuffer.subarray(0, 4);
  if (!magic.equals(CVF1_MAGIC)) {
    throw new DecryptionError('Invalid CVF1 file magic header');
  }

  const salt = encryptedBuffer.subarray(4, 20);
  const iv = encryptedBuffer.subarray(20, 32);
  const authTag = encryptedBuffer.subarray(32, 48);
  const ciphertext = encryptedBuffer.subarray(48);

  const { plainBuffer, keyFingerprint } = aesGcmDecrypt(salt, iv, authTag, ciphertext, passphrase);
  return {
    plainBuffer,
    algorithm: ALGORITHM,
    keyFingerprint,
    plainSizeBytes: plainBuffer.length,
  };
}

/**
 * Hashes a user password with scryptSync(password, saltHex, 64) stored as <saltHex>:<hashHex>.
 */
export function hashPassword(password: string): string {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(password, saltHex, 64).toString('hex');
  return `${saltHex}:${hashHex}`;
}

/**
 * Verifies a password against a stored <saltHex>:<hashHex> scrypt hash.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [saltHex, expectedHashHex] = parts;
  if (!saltHex || !expectedHashHex) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHashHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, saltHex, 64);
  if (expectedBuf.length !== derivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, derivedBuf);
}
