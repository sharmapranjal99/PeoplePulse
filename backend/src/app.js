import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { createApiRouter } from './routes/index.js';
import { createRateLimiters, DEFAULT_LIMITS } from './middleware/rateLimits.js';
import { rejectUnsafeKeys, csrfProtection } from './middleware/security.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { createAiService } from './services/aiService.js';

export function createApp(config, { rateLimits = DEFAULT_LIMITS, aiService = createAiService(config.groq) } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Trust exactly the configured number of proxy hops (never "true"), so a client
  // cannot choose its own IP by sending X-Forwarded-For (see TRUST_PROXY_HOPS).
  const hops = config.trustProxyHops ?? (config.isProduction ? 1 : 0);
  if (hops > 0) app.set('trust proxy', hops);

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || config.clientOrigins.includes(origin)),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-Requested-With'],
      maxAge: 600,
    })
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(rejectUnsafeKeys);
  app.use('/api', csrfProtection(config.clientOrigins));

  app.use('/api', createApiRouter({ config, limiters: createRateLimiters(rateLimits), aiService }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
