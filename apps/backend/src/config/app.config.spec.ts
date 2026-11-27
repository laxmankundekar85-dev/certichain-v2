import { validateConfig } from './app.config';

describe('app.config production secret enforcement', () => {
  const baseEnv = {
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/certichain',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    ISSUER_PRIVATE_KEY: '0x' + '1'.repeat(64),
  };

  it('allows development defaults without production VC/metrics secrets', () => {
    const cfg = validateConfig({ ...baseEnv, NODE_ENV: 'development' });
    expect(cfg.NODE_ENV).toBe('development');
  });

  it('fails fast in production when VC_ED25519_PRIVATE_KEY, METRICS_BEARER_TOKEN, or CONTRACT_ADDRESS is missing', () => {
    expect(() =>
      validateConfig({
        ...baseEnv,
        NODE_ENV: 'production',
      }),
    ).toThrow('Application configuration is invalid');
  });

  it('passes in production when all required secrets and contract address are configured', () => {
    const cfg = validateConfig({
      ...baseEnv,
      NODE_ENV: 'production',
      VC_ED25519_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nMC4CAQAwBQYDK2VwBCIEIA==\n-----END PRIVATE KEY-----',
      METRICS_BEARER_TOKEN: 'metrics-secret-token-123456',
      CONTRACT_ADDRESS: '0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f',
    });
    expect(cfg.NODE_ENV).toBe('production');
  });
});

