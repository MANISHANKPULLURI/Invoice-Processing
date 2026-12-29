import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  REDIS_URL: z.url().default('redis://localhost:6379'),
  GROQ_API_KEY: z.string().default(''),
  GROQ_MODEL: z.string().min(1).default('openai/gpt-oss-120b'),
  GROQ_VISION_MODEL: z.string().min(1).default('qwen/qwen3.8-27b'),
});

/**
 * Parses and validates the process environment.
 */
function loadEnv(): z.infer<typeof envSchema> {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.message}`);
  }
  return parsed.data;
}

export const env = loadEnv();
