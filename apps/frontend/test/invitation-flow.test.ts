import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

function resolveInvitationType(rawType: string | null): 'institution' | 'issuer' {
  return rawType === 'institution' ? 'institution' : 'issuer';
}

function validateInvitationInput(
  token: string,
  password: string,
  flowType: 'institution' | 'issuer',
): string | null {
  if (!token.trim() || token.trim().length < 8) {
    return 'A valid invitation token is required';
  }
  if (flowType === 'institution' && password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (password && password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  return null;
}

describe('Invitation acceptance flow routing & validation', () => {
  it('selects institution flow when type=institution', () => {
    const params = new URLSearchParams('type=institution&token=abc123456789');
    assert.equal(resolveInvitationType(params.get('type')), 'institution');
  });

  it('defaults to issuer flow when type is absent or issuer', () => {
    assert.equal(resolveInvitationType(null), 'issuer');
    assert.equal(resolveInvitationType('issuer'), 'issuer');
  });

  it('rejects missing or short invitation tokens for both flows', () => {
    assert.equal(
      validateInvitationInput('', 'StrongPass123!', 'institution'),
      'A valid invitation token is required',
    );
    assert.equal(
      validateInvitationInput('short', 'StrongPass123!', 'issuer'),
      'A valid invitation token is required',
    );
  });

  it('enforces minimum 8-character password for institution invitation acceptance', () => {
    assert.equal(
      validateInvitationInput('valid-token-123456', 'short', 'institution'),
      'Password must be at least 8 characters',
    );
    assert.equal(
      validateInvitationInput('valid-token-123456', 'StrongPass123!', 'institution'),
      null,
    );
  });
});
