import { customAlphabet } from 'nanoid';

const nanoid = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6);

/**
 * Generate a human-readable, collision-resistant certificate ID:
 * CERT-{INSTITUTION_CODE}-{YEAR}-{6_CHAR_ID}
 */
export function generateCertificateId(institutionName: string): string {
  const code =
    institutionName
      .replace(/[^a-zA-Z0-9\s]/g, '')
      .trim()
      .split(/\s+/)
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 5) || 'INST';

  const year = new Date().getFullYear();
  return `CERT-${code}-${year}-${nanoid()}`;
}

