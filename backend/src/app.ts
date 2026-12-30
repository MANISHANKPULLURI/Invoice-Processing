import express, { type Express } from 'express';
import { env } from './config/env';
import type { AppContext } from './interfaces/app-context';
import { createCors } from './middlewares/cors.middleware';
import { securityHeaders } from './middlewares/security-headers.middleware';
import { errorHandler } from './middlewares/error.middleware';
import { createBatchRouter } from './routes/batch.routes';
import { createDashboardRouter } from './routes/dashboard.routes';
import { createDemoRouter } from './routes/demo.routes';
import { healthRouter } from './routes/health.routes';
import { createInvoiceRouter } from './routes/invoice.routes';
import { createReviewQueueRouter } from './routes/review-queue.routes';
import { createSampleRouter } from './routes/sample.routes';
import { createSettingsRouter } from './routes/settings.routes';

/**
 * Builds the Express app with all API routes wired to the given context.
 */
export function createApp(context: AppContext): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(createCors(env.FRONTEND_URL));
  app.use(express.json());
  app.use('/health', healthRouter);
  app.use('/api/batches', createBatchRouter(context));
  app.use('/api/invoices', createInvoiceRouter(context));
  app.use('/api/review-queue', createReviewQueueRouter(context));
  app.use('/api/settings', createSettingsRouter(context));
  app.use('/api/dashboard', createDashboardRouter(context));
  app.use('/api/samples', createSampleRouter(context));
  app.use('/api/demo', createDemoRouter(context));
  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  app.use(errorHandler);
  return app;
}
