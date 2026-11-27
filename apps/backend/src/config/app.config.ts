import { registerAs } from '@nestjs/config';
import { z } from 'zod';

/**
 * Application configuration schema using Zod.
 * All required environment variables are validated on startup.
 * Missing or invalid variables cause the application to fail fast with a clear message.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  API_PREFIX: z.string().default('api'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Redis
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().optional(),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 chars'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // Blockchain
  BLOCKCHAIN_RPC_URL: z.string().url().default('http://127.0.0.1:8545'),
  BLOCKCHAIN_NETWORK: z.string().default('hardhat-local'),
  ISSUER_PRIVATE_KEY: z.string().min(1, 'ISSUER_PRIVATE_KEY is required'),
  CONTRACT_ADDRESS: z.string().default('0x0000000000000000000000000000000000000000'),
  CHAIN_ID: z.coerce.number().default(31337),
  TX_CONFIRMATIONS: z.coerce.number().default(1),
  ETHERSCAN_BASE_URL: z.string().default('https://sepolia.etherscan.io'),

  // Storage
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_PATH: z.string().default('./uploads'),

  // Rate limiting
  THROTTLE_TTL: z.coerce.number().default(60),
  THROTTLE_LIMIT: z.coerce.number().default(100),
});

export type AppConfig = z.infer<typeof envSchema>;

/**
 * Called by ConfigModule on startup. Throws a detailed error if validation fails.
 */
export function validateConfig(config: Record<string, unknown>): AppConfig {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const formatted = result.error.format();
    console.error('❌ Invalid environment configuration:');
    console.error(JSON.stringify(formatted, null, 2));
    throw new Error('Application configuration is invalid. Check .env file.');
  }
  return result.data;
}

export const appConfig = registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  apiPrefix: process.env.API_PREFIX || 'api',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
}));

