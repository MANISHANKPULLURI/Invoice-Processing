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

  test('sends security headers and hides the framework', async () => {
    const response = await request(app).get('/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  test('refuses a browser call from another origin', async () => {
    const response = await request(app).get('/health').set('Origin', 'https://evil.example');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('returns 404 for an unknown route', async () => {
    const response = await request(app).get('/missing');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Not found' });
  });
});
