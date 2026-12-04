// Starts the API in PRODUCTION cookie/proxy mode for local deployment checks
// (Secure + SameSite=None + HttpOnly cookie, trusted proxy hops), but against the
// dedicated, disposable peoplepulse_test database only.
// Usage: node test/prodLikeServer.js [port] [clientOrigin] [trustProxyHops]
import mongoose from 'mongoose';
import { config, resetTestDatabase, TEST_DB } from './helpers.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { createApp } from '../src/app.js';

const port = Number(process.argv[2] || 5002);
const clientOrigin = process.argv[3] || 'http://localhost:5182';
const trustProxyHops = Number(process.argv[4] || 1);

const prodLike = Object.freeze({ ...config, nodeEnv: 'production', isProduction: true, port, clientOrigins: [clientOrigin], trustProxyHops });
await connectDatabase(prodLike);
if (mongoose.connection.db.databaseName !== TEST_DB) throw new Error('Refusing to start: not connected to the test database.');
await resetTestDatabase();

const server = createApp(prodLike).listen(port, () => {
  console.log(`prod-like API on :${port} → db "${TEST_DB}", origin ${clientOrigin}, trust proxy hops ${trustProxyHops}`);
});
const shutdown = () => server.close(async () => {
  const db = mongoose.connection.db;
  if (db?.databaseName === TEST_DB) await db.dropDatabase();
  await disconnectDatabase();
  process.exit(0);
});
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
