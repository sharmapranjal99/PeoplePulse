// Sets a new password for one PeoplePulse admin account and signs that account out
// everywhere (all existing sessions become invalid immediately).
//
//   npm run reset-password -- admin@yourcompany.com
//
// - The new password is typed at a hidden prompt (twice); it is never printed, logged
//   or passed on the command line, so it does not end up in shell history.
// - Same rules and hashing as sign-up (8-72 characters, bcrypt cost 12).
// - Uses MONGODB_URI from backend/.env and only the PeoplePulse application database.
// - Changes exactly two fields of one user: passwordHash and tokenVersion (+1).
import dns from 'node:dns';
import mongoose from 'mongoose';
import { loadEnvFile, getConfig } from '../src/config/env.js';
import { resetAdminPassword } from '../src/services/passwordReset.js';

function hiddenPrompt(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) { reject(new Error('Run this in an interactive terminal (hidden password prompt).')); return; }
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') { finish(); resolve(value); return; }
        if (ch === '\u0003') { finish(); reject(new Error('Cancelled.')); return; }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    const finish = () => { stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); };
    stdin.on('data', onData);
  });
}

const email = (process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Usage: npm run reset-password -- <admin email>');
  process.exit(1);
}

loadEnvFile();
const config = getConfig();
if (!config.dbName.startsWith('peoplepulse') || config.dbName.endsWith('_test')) {
  console.error(`Refusing to run against database "${config.dbName}".`);
  process.exit(1);
}
if (config.dnsServers.length) dns.setServers(config.dnsServers);

try {
  const password = await hiddenPrompt('New password: ');
  const confirm = await hiddenPrompt('Repeat new password: ');
  if (password !== confirm) throw new Error('The passwords do not match. Nothing was changed.');
  await mongoose.connect(config.mongoUri, { dbName: config.dbName, serverSelectionTimeoutMS: 15000 });
  await resetAdminPassword(email, password);
  console.log('Password changed. All existing sessions for this account are now signed out.');
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
