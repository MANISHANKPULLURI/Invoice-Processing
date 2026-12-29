import express from 'express';
import { errorHandler } from './middlewares/error.middleware';
import { healthRouter } from './routes/health.routes';

export const app = express();

app.disable('x-powered-by');
app.use(express.json());
app.use('/health', healthRouter);
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});
app.use(errorHandler);
