import { loadEnvFile, getConfig } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { createApp } from './app.js';

loadEnvFile();

let config;
try {
  config = getConfig();
} catch (err) {
  console.error(err.message); // names the invalid variables only, never their values
  process.exit(1);
}

try {
  await connectDatabase(config);
  console.log(`MongoDB connected (database "${config.dbName}")`);
} catch (err) {
  console.error('MongoDB connection failed:', err.message.replace(/mongodb(\+srv)?:\/\/[^\s]+/g, '[redacted-uri]'));
  process.exit(1);
}

const app = createApp(config);
const server = app.listen(config.port, () => {
  console.log(`PeoplePulse API listening on port ${config.port} (${config.nodeEnv})`);
  console.log(`Groq AI: ${config.groq.enabled ? `configured (model ${config.groq.model})` : 'not configured - live AI generation unavailable'}`);
});

async function shutdown(signal) {
  console.log(`${signal} received - shutting down`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
