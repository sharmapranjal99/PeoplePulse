import dns from 'node:dns';
import mongoose from 'mongoose';

// Global Mongoose hardening:
// - strictQuery: unknown filter fields are dropped instead of passed through
// - sanitizeFilter: wraps any object containing $-operators in a query filter in
//   $eq, so user input like { "$ne": null } can never become a query operator
mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', true);

export async function connectDatabase({ mongoUri, dbName, dnsServers = [] }) {
  // Optional per-process DNS override (see DNS_SERVERS in .env.example)
  if (dnsServers.length) dns.setServers(dnsServers);
  await mongoose.connect(mongoUri, {
    dbName,
    serverSelectionTimeoutMS: 10000,
    autoIndex: true, // small app: let Mongoose ensure the unique indexes on start
  });
  // Make sure unique indexes exist before accepting traffic (duplicate protection)
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

export const isDatabaseReady = () => mongoose.connection.readyState === 1;
