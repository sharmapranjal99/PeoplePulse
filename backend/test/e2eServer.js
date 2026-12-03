// Starts the REAL backend for browser end-to-end tests, but against the dedicated,
// disposable peoplepulse_test database (never the application database).
// Usage: node test/e2eServer.js [port] [clientOrigin]
import mongoose from 'mongoose';
import { config, resetTestDatabase, TEST_DB } from './helpers.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { createApp } from '../src/app.js';

const port = Number(process.argv[2] || 5001);
const clientOrigin = process.argv[3] || 'http://localhost:5181';

const e2eConfig = Object.freeze({ ...config, port, clientOrigins: [clientOrigin] });
await connectDatabase(e2eConfig);
if (mongoose.connection.db.databaseName !== TEST_DB) throw new Error('Refusing to start: not connected to the test database.');
await resetTestDatabase(); // guarded: only an empty or test-marked peoplepulse_test is reset

const server = createApp(e2eConfig).listen(port, () => {
  console.log(`E2E API on http://localhost:${port}/api → database "${TEST_DB}", CORS origin ${clientOrigin}, Groq ${e2eConfig.groq.enabled ? 'configured' : 'not configured'}`);
});

async function shutdown() {
  server.close(async () => {
    const db = mongoose.connection.db;
    if (db?.databaseName === TEST_DB) await db.dropDatabase();
    await disconnectDatabase();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
