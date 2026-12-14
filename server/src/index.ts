import fs from 'fs';
import { createApp } from './app';
import { loadConfig } from './config';
import { closeDatabase, getDatabase } from './db/connection';
import { applySchema } from './db/schema';
import { seedSampleTables } from './db/seed';

const config = loadConfig();

if (config.jwtSecretIsDefault) {
  console.warn(
    '[cipher-vault] WARNING: JWT_SECRET is not set; using deterministic development secret.'
  );
}

fs.mkdirSync(config.storageDir, { recursive: true });
const db = getDatabase(config.dbPath);
applySchema(db);
seedSampleTables(db);

const app = createApp({ db, config });

const server = app.listen(config.port, () => {
  console.log(`[cipher-vault] Server listening on http://localhost:${config.port}`);
});

function shutdown() {
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
