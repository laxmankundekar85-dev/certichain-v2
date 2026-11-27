import { createHash } from 'crypto';

/**
 * Compute lowercase hex SHA-256 digest of a Buffer.
 */
export function computeSha256Hex(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

/**
 * Convert a 64-char SHA-256 hex digest to 0x-prefixed bytes32 for Solidity.
 */
export function sha256HexToBytes32(hex: string): string {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (!/^[a-fA-F0-9]{64}$/.test(clean)) {
    throw new Error('Invalid SHA-256 hex string');
  }
  return `0x${clean.toLowerCase()}`;
}

