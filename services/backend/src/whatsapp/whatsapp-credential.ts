import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export function whatsappCredentialKey(hex?: string) {
  return hex && /^[a-f\d]{64}$/i.test(hex) ? Buffer.from(hex, 'hex') : null;
}

export function encryptWhatsappToken(
  token: string,
  key: Buffer,
  scope: string,
) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(scope));
  const encrypted = Buffer.concat([
    cipher.update(token, 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}

export function decryptWhatsappToken(
  value: string,
  key: Buffer,
  scope: string,
) {
  const encrypted = Buffer.from(value, 'base64');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    encrypted.subarray(0, 12),
  );
  decipher.setAAD(Buffer.from(scope));
  decipher.setAuthTag(encrypted.subarray(12, 28));
  return Buffer.concat([
    decipher.update(encrypted.subarray(28)),
    decipher.final(),
  ]).toString('utf8');
}
