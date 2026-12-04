// Environment loading + startup validation. Secret VALUES are never printed;
// errors only name the variable that is missing or invalid.
import { existsSync } from 'node:fs';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';

const ENV_FILE = fileURLToPath(new URL('../../.env', import.meta.url));
const NODE_ENVS = ['development', 'production', 'test'];
// Verified available on the project's Groq free-tier account (Dec 2026):
// valid JSON output in < 1 s, ~500 tokens per feedback request.
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';

// Loads backend/.env if present (local development). Hosting platforms inject
// real environment variables instead; existing process.env values win.
export function loadEnvFile(path = ENV_FILE) {
  if (existsSync(path)) process.loadEnvFile(path);
}

function parseOrigins(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Validates and returns the runtime configuration.
 * @throws {Error} listing every invalid variable (names only, never values)
 */
export function getConfig(env = process.env) {
  const problems = [];
  const nodeEnv = env.NODE_ENV || 'development';
  if (!NODE_ENVS.includes(nodeEnv)) problems.push(`NODE_ENV must be one of ${NODE_ENVS.join(', ')}`);

  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('PORT must be an integer between 1 and 65535');

  const mongoUri = String(env.MONGODB_URI || '').trim();
  let dbName = 'peoplepulse';
  if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
    problems.push('MONGODB_URI is missing or is not a mongodb:// / mongodb+srv:// connection string');
  } else {
    try {
      const path = new URL(mongoUri).pathname.replace(/^\//, '');
      if (path) dbName = decodeURIComponent(path);
    } catch {
      problems.push('MONGODB_URI could not be parsed');
    }
  }

  const jwtSecret = String(env.JWT_SECRET || '');
  if (jwtSecret.length < 32) problems.push('JWT_SECRET is missing or shorter than 32 characters (run: npm run gen:jwt-secret)');

  const clientOrigins = parseOrigins(env.CLIENT_URL || 'http://localhost:5173');
  for (const origin of clientOrigins) {
    try {
      const u = new URL(origin);
      if (u.origin !== origin) problems.push('CLIENT_URL entries must be bare origins like https://app.example.com (no path or trailing slash)');
    } catch {
      problems.push('CLIENT_URL contains an invalid URL');
    }
  }
  if (nodeEnv === 'production' && clientOrigins.some((o) => !o.startsWith('https://'))) {
    problems.push('CLIENT_URL must use https:// in production');
  }

  // Optional: DNS servers for Node's resolver (needed only on machines where Node's
  // default resolver refuses the SRV lookups used by mongodb+srv:// URIs)
  const dnsServers = parseOrigins(env.DNS_SERVERS);
  if (dnsServers.some((ip) => !isIP(ip))) problems.push('DNS_SERVERS must be a comma-separated list of IP addresses');

  // Number of reverse proxies in front of Express whose X-Forwarded-For entries are
  // trusted (Render = 1; Vercel → Render = 2 once verified). Default: 1 in
  // production, 0 (none) otherwise. Rate limiting does not rely on this alone.
  const trustProxyHops = env.TRUST_PROXY_HOPS === undefined || env.TRUST_PROXY_HOPS === ''
    ? (nodeEnv === 'production' ? 1 : 0)
    : Number(env.TRUST_PROXY_HOPS);
  if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 5) {
    problems.push('TRUST_PROXY_HOPS must be an integer between 0 and 5');
  }

  if (problems.length) {
    const error = new Error(`Invalid configuration:\n - ${problems.join('\n - ')}`);
    error.code = 'CONFIG_INVALID';
    throw error;
  }

  const groqApiKey = String(env.GROQ_API_KEY || '').trim();
  return Object.freeze({
    nodeEnv,
    isProduction: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    port,
    mongoUri,
    dbName,
    jwtSecret,
    clientOrigins,
    dnsServers,
    trustProxyHops,
    groq: Object.freeze({
      apiKey: groqApiKey,
      enabled: groqApiKey.length > 0,
      model: String(env.GROQ_MODEL || DEFAULT_GROQ_MODEL).trim(),
    }),
  });
}
