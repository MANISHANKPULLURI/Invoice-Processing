import { afterAll, describe, expect, test } from 'bun:test';
import request from 'supertest';
import { app } from '../src/app';
import { redis } from '../src/config/redis';

describe('GET /health', () => {
  afterAll(async () => {
    await redis.quit();
  });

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
