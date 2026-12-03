// Writes a strong random JWT_SECRET into backend/.env WITHOUT printing it.
// - Creates backend/.env from .env.example if it does not exist yet.
// - Only fills JWT_SECRET when it is empty (never overwrites an existing secret).
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
const examplePath = fileURLToPath(new URL('../.env.example', import.meta.url));

if (!existsSync(envPath)) {
  copyFileSync(examplePath, envPath);
  console.log('Created backend/.env from .env.example');
}

const content = readFileSync(envPath, 'utf8');
const match = content.match(/^JWT_SECRET=(.*)$/m);
if (match && match[1].trim() !== '') {
  console.log('JWT_SECRET is already set - left unchanged.');
} else {
  const secret = randomBytes(48).toString('base64url'); // 64 characters, 384 bits
  const next = match
    ? content.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`)
    : `${content.trimEnd()}\nJWT_SECRET=${secret}\n`;
  writeFileSync(envPath, next);
  console.log('JWT_SECRET generated and saved to backend/.env (value not shown).');
}
