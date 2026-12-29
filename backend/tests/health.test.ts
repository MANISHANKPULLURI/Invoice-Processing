import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import request from 'supertest';
import { createApp } from '../src/app';
import { redis } from '../src/config/redis';
import { RedisJobQueues } from '../src/queues/queues';
import { cleanupTestContext, createTestContext, type TestContext } from './helpers';

let context: TestContext;
let queues: RedisJobQueues;
let app: ReturnType<typeof createApp>;

beforeAll(() => {
  context = createTestContext();
  queues = new RedisJobQueues({
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
    prefix: context.prefix,
  });
  app = createApp({ repos: context.repos, queues });
});

afterAll(async () => {
  await queues.close();
  await cleanupTestContext(context);
  await redis.quit();
});

describe('GET /health', () => {
  test('returns ok when Redis is reachable', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', redis: 'ok' });
  });

  test('returns 404 for an unknown route', async () => {
    const response = await request(app).get('/missing');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Not found' });
  });
});
