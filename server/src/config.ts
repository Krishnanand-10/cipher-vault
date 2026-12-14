import path from 'path';

export interface AppConfig {
  port: number;
  jwtSecret: string;
  jwtSecretIsDefault: boolean;
  smtpSecret: string;
  dbPath: string;
  storageDir: string;
  clientOrigin: string;
  maxFileSizeBytes: number;
}

const DEFAULT_DEV_JWT_SECRET = 'cipher-vault-dev-jwt-secret-change-in-production';

export function loadConfig(): AppConfig {
  const envJwtSecret = process.env.JWT_SECRET;
  const jwtSecret = envJwtSecret && envJwtSecret.trim().length > 0 ? envJwtSecret : DEFAULT_DEV_JWT_SECRET;
  const jwtSecretIsDefault = !envJwtSecret || envJwtSecret.trim().length === 0;

  const envSmtpSecret = process.env.SMTP_SECRET;
  const smtpSecret = envSmtpSecret && envSmtpSecret.trim().length > 0 ? envSmtpSecret : jwtSecret;

  const port = Number(process.env.PORT) || 3001;
  const dbPath = process.env.DB_PATH || path.resolve(__dirname, '../data/cipher-vault.db');
  const storageDir = process.env.STORAGE_DIR || path.resolve(__dirname, '../storage');
  const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

  return {
    port,
    jwtSecret,
    jwtSecretIsDefault,
    smtpSecret,
    dbPath,
    storageDir,
    clientOrigin,
    maxFileSizeBytes: 25 * 1024 * 1024, // 25 MB
  };
}
