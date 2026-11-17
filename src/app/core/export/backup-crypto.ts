/** Enveloppe de sauvegarde chiffrée EthnoVigil (ADR-0020). Aucune donnée en clair n’y figure. */
export const BACKUP_FORMAT = 'ethnovigil-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_ITERATIONS = 600_000;
export const MIN_PASSPHRASE_LENGTH = 12;
const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

export interface BackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: string;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  data: string;
}

export class BackupError extends Error {
  constructor(readonly code: 'weak_passphrase' | 'invalid_file' | 'unsupported_version' | 'wrong_passphrase_or_corrupted' | 'too_large', message: string) { super(message); }
}

export async function encryptBackup(payload: unknown, passphrase: string, iterations = BACKUP_ITERATIONS): Promise<BackupEnvelope> {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) throw new BackupError('weak_passphrase', `La phrase secrète doit contenir au moins ${MIN_PASSPHRASE_LENGTH} caractères.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, iterations);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: new Date().toISOString(),
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toBase64(salt) }, cipher: { name: 'AES-GCM', iv: toBase64(iv) }, data: toBase64(new Uint8Array(ciphertext)) };
}

export async function decryptBackup(text: string, passphrase: string): Promise<unknown> {
  if (text.length > MAX_BACKUP_BYTES * 1.4) throw new BackupError('too_large', 'Fichier de sauvegarde trop volumineux.');
  const envelope = parseEnvelope(text);
  const key = await deriveKey(passphrase, fromBase64(envelope.kdf.salt), envelope.kdf.iterations);
  try {
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(envelope.cipher.iv) }, key, fromBase64(envelope.data));
    return JSON.parse(new TextDecoder().decode(plaintext)) as unknown;
  } catch {
    // AES-GCM authentifie le contenu : une phrase erronée et un fichier altéré sont indiscernables.
    throw new BackupError('wrong_passphrase_or_corrupted', 'Phrase secrète incorrecte ou fichier altéré.');
  }
}

function parseEnvelope(text: string): BackupEnvelope {
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new BackupError('invalid_file', 'Ce fichier n’est pas une sauvegarde EthnoVigil.'); }
  const envelope = value as Partial<BackupEnvelope> | null;
  if (!envelope || envelope.format !== BACKUP_FORMAT) throw new BackupError('invalid_file', 'Ce fichier n’est pas une sauvegarde EthnoVigil.');
  if (envelope.version !== BACKUP_VERSION) throw new BackupError('unsupported_version', 'Version de sauvegarde non prise en charge.');
  const iterations = envelope.kdf?.iterations;
  if (envelope.kdf?.name !== 'PBKDF2' || envelope.kdf.hash !== 'SHA-256' || typeof iterations !== 'number' || !Number.isInteger(iterations) || iterations < 100_000 || iterations > 5_000_000
    || typeof envelope.kdf.salt !== 'string' || envelope.cipher?.name !== 'AES-GCM' || typeof envelope.cipher.iv !== 'string' || typeof envelope.data !== 'string')
    throw new BackupError('invalid_file', 'Paramètres de chiffrement invalides.');
  return envelope as BackupEnvelope;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch { throw new BackupError('invalid_file', 'Encodage de sauvegarde invalide.'); }
}
