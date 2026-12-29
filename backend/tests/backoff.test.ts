import { describe, expect, test } from 'bun:test';
import { createExtractBackoff } from '../src/queues/backoff';
import { AiRequestError } from '../src/services/groq-extractor';

describe('createExtractBackoff', () => {
  const backoff = createExtractBackoff(1000, 20000);

  test('waits exponentially for ordinary errors', async () => {
    expect(await backoff(1, 'custom', new Error('boom'))).toBe(1000);
    expect(await backoff(2, 'custom', new Error('boom'))).toBe(2000);
    expect(await backoff(3, 'custom', new Error('boom'))).toBe(4000);
  });

  test('waits much longer for an AI rate limit error', async () => {
    const limited = new AiRequestError('Rate limit reached', 429);
    expect(await backoff(1, 'custom', limited)).toBe(20000);
    expect(await backoff(3, 'custom', limited)).toBe(60000);
  });

  test('treats other AI errors as ordinary', async () => {
    expect(await backoff(1, 'custom', new AiRequestError('Server error', 500))).toBe(1000);
  });
});
