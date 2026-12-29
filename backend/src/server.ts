import Redis from 'ioredis';
import { createApp } from './app';
import { env } from './config/env';
import { APP_REDIS_PREFIX } from './config/queue';
import { createRepositories } from './config/repositories';
import { RedisJobQueues } from './queues/queues';
import { seedIfEmpty } from './repositories/seed';
import { requeueUnfinished } from './services/batch.service';
import { createProductionExtractor } from './services/extractor-factory';
import { startWorkers, type RunningWorkers } from './workers/index';

/**
 * Starts the API process, loads seed data, re-queues unfinished work and optionally runs workers.
 */
async function main(): Promise<void> {
  const client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  const repos = createRepositories(client, APP_REDIS_PREFIX);
  const queues = new RedisJobQueues({ url: env.REDIS_URL, prefix: APP_REDIS_PREFIX });
  await seedIfEmpty(repos);
  await requeueUnfinished({ repos, queues });

  const context = { repos, queues };
  let workers: RunningWorkers | null = null;
  if (env.RUN_WORKER) {
    const extractor = await createProductionExtractor(client, APP_REDIS_PREFIX);
    workers = startWorkers({
      context,
      extractor,
      redisUrl: env.REDIS_URL,
      prefix: APP_REDIS_PREFIX,
      rateMax: env.EXTRACT_RATE_MAX,
      rateDurationMs: env.EXTRACT_RATE_DURATION_MS,
    });
  }

  const app = createApp(context);
  app.listen(env.PORT, () => {
    console.log(`API listening on port ${env.PORT}`);
  });

  /**
   * Closes workers, queues and Redis connections on shutdown signals.
   */
  const shutdown = async (): Promise<void> => {
    if (workers !== null) {
      await workers.close();
    }
    await queues.close();
    await client.quit();
    process.exit(0);
  };
  process.once('SIGINT', () => {
    void shutdown();
  });
  process.once('SIGTERM', () => {
    void shutdown();
  });
}

void main().catch((error: unknown) => {
  console.error('Failed to start API:', error);
  process.exit(1);
});
