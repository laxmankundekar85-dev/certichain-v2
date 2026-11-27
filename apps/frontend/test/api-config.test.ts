import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeApiBaseUrl, resolveApiBaseUrl } from '../src/services/api.ts';

describe('Frontend API base URL resolution', () => {
  it('uses VITE_API_BASE_URL when set (preserving production config)', () => {
    assert.equal(
      resolveApiBaseUrl({
        VITE_API_BASE_URL: 'https://certichain-backend.onrender.com/api',
      }),
      'https://certichain-backend.onrender.com/api',
    );
  });

  it('prefers VITE_API_BASE_URL over VITE_API_URL when both are set', () => {
    assert.equal(
      resolveApiBaseUrl({
        VITE_API_BASE_URL: 'https://primary.example.com/api',
        VITE_API_URL: 'https://fallback.example.com/api',
      }),
      'https://primary.example.com/api',
    );
  });

  it('falls back to VITE_API_URL when VITE_API_BASE_URL is unset or blank', () => {
    assert.equal(
      resolveApiBaseUrl({
        VITE_API_URL: 'https://staging-backend.onrender.com',
      }),
      'https://staging-backend.onrender.com/api',
    );

    assert.equal(
      resolveApiBaseUrl({
        VITE_API_BASE_URL: '   ',
        VITE_API_URL: 'https://staging-backend.onrender.com/api/',
      }),
      'https://staging-backend.onrender.com/api',
    );
  });

  it('falls back to localhost development URL when neither variable is set', () => {
    assert.equal(resolveApiBaseUrl({}), 'http://localhost:3000/api');
    assert.equal(
      resolveApiBaseUrl({ VITE_API_BASE_URL: '', VITE_API_URL: '' }),
      'http://localhost:3000/api',
    );
  });

  it('normalizes trailing slashes and never duplicates /api', () => {
    assert.equal(
      normalizeApiBaseUrl('https://staging.example.com/'),
      'https://staging.example.com/api',
    );
    assert.equal(
      normalizeApiBaseUrl('https://staging.example.com/api'),
      'https://staging.example.com/api',
    );
    assert.equal(
      normalizeApiBaseUrl('https://staging.example.com/api///'),
      'https://staging.example.com/api',
    );
  });
});

