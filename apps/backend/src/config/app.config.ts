import { registerAs } from '@nestjs/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  API_PREFIX: z.string().default('api'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Redis (supports REDIS_URL for Render/Upstash or REDIS_HOST/REDIS_PORT for local)
  REDIS_URL: z.string().optional(),
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_TLS: z.string().optional(),

  // JWT & Auth Hardening
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 chars'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  AUTH_MAX_FAILED_ATTEMPTS: z.coerce.number().int().min(1).default(5),
  AUTH_LOCKOUT_MINUTES: z.coerce.number().int().min(1).default(15),

  // Blockchain
  BLOCKCHAIN_RPC_URL: z.string().url().default('http://127.0.0.1:8545'),
  SEPOLIA_RPC_URL: z.string().url().optional(),
  BLOCKCHAIN_NETWORK: z.string().default('hardhat-local'),
  ISSUER_PRIVATE_KEY: z.string().min(1, 'ISSUER_PRIVATE_KEY is required'),
  BLOCKCHAIN_SIGNER_PRIVATE_KEY: z.string().optional(),
  CONTRACT_ADDRESS: z.string().default('0x0000000000000000000000000000000000000000'),
  CONTRACT_V2_ADDRESS: z.string().optional(),
  CONTRACT_V3_ADDRESS: z.string().default('0x0000000000000000000000000000000000000000'),
  ALLOW_MAINNET: z.coerce.boolean().default(false),
  INDEXER_INTERVAL_MS: z.coerce.number().int().min(0).default(30000),
  CHAIN_ID: z.coerce.number().default(31337),
  TX_CONFIRMATIONS: z.coerce.number().default(1),
  ETHERSCAN_BASE_URL: z.string().default('https://sepolia.etherscan.io'),
  RECONCILIATION_INTERVAL_MS: z.coerce.number().int().min(0).default(120000),

  // Storage
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_PATH: z.string().default('./uploads'),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('ap-south-1'),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),

  // Rate limiting
  THROTTLE_TTL: z.coerce.number().default(60),
  THROTTLE_LIMIT: z.coerce.number().default(100),

  // Email (SMTP) & Verifiable Credentials
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().default('noreply@certichain.edu'),
  CORS_ORIGIN: z.string().optional(),
  VC_ISSUER_DID: z.string().default('did:web:certichain.edu'),
  VC_ED25519_PRIVATE_KEY: z.string().optional(),
  METRICS_BEARER_TOKEN: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.NODE_ENV === 'production') {
    if (!data.VC_ED25519_PRIVATE_KEY || data.VC_ED25519_PRIVATE_KEY.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['VC_ED25519_PRIVATE_KEY'],
        message: 'VC_ED25519_PRIVATE_KEY is required in production',
      });
    }
    if (!data.METRICS_BEARER_TOKEN || data.METRICS_BEARER_TOKEN.trim().length < 16) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['METRICS_BEARER_TOKEN'],
        message: 'METRICS_BEARER_TOKEN (min 16 chars) is required in production',
      });
    }
    if (
      !data.CONTRACT_ADDRESS ||
      data.CONTRACT_ADDRESS === '0x0000000000000000000000000000000000000000'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CONTRACT_ADDRESS'],
        message: 'Valid deployed CONTRACT_ADDRESS is required in production',
      });
    }
  }
});

export type AppConfig = z.infer<typeof envSchema>;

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
