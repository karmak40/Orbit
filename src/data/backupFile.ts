/**
 * The password-protected backup file (S7). Unlike the plain export, this is
 * meant to sit in someone's Drive, email or a USB stick, so everything in it
 * is encrypted with a key derived from a password only the user knows:
 *
 *   scrypt(password, salt)  →  256-bit key  →  AES-256-GCM(contents)
 *
 * GCM is a real AEAD (unlike the field scheme in crypto.ts — see S8): a wrong
 * password and a tampered file both fail the tag check and nothing is
 * decrypted. The envelope's header (format, KDF and its parameters, nonce) is
 * bound in as associated data, so it can't be swapped either. Parameters are
 * stored in the file, so they can be raised later without orphaning old
 * backups. Pure JS (@noble), so it behaves the same on Android, iOS and web.
 */
import { gcm } from '@noble/ciphers/aes';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils';
import { scryptAsync } from '@noble/hashes/scrypt';
import * as Crypto from 'expo-crypto';

import { BackupError, type BackupContents, parseBackupContents } from '../core/backup';
import { utf8Decode } from './crypto';

const FORMAT = 'orbit-backup';
const ENVELOPE_VERSION = 1;

/** ~0.1 s in V8, a couple of seconds on a budget phone's Hermes — paid once per backup or restore. */
export const DEFAULT_KDF = { N: 2 ** 15, r: 8, p: 1 } as const;

type Envelope = {
  format: typeof FORMAT;
  envelope: number;
  kdf: { name: 'scrypt'; N: number; r: number; p: number; salt: string };
  cipher: { name: 'aes-256-gcm'; nonce: string };
  data: string;
};

function header(e: Omit<Envelope, 'data'>): Uint8Array {
  return utf8ToBytes(JSON.stringify([e.format, e.envelope, e.kdf, e.cipher]));
}

async function deriveKey(password: string, kdf: Envelope['kdf'], onProgress?: (p: number) => void): Promise<Uint8Array> {
  return scryptAsync(password.normalize('NFC'), hexToBytes(kdf.salt), {
    N: kdf.N,
    r: kdf.r,
    p: kdf.p,
    dkLen: 32,
    onProgress,
  });
}

/** Encrypts backup contents into the text of a `.orbit` file. */
export async function sealBackup(
  contents: BackupContents,
  password: string,
  opts: { kdf?: { N: number; r: number; p: number }; onProgress?: (p: number) => void } = {}
): Promise<string> {
  const kdfParams = opts.kdf ?? DEFAULT_KDF;
  const head: Omit<Envelope, 'data'> = {
    format: FORMAT,
    envelope: ENVELOPE_VERSION,
    kdf: { name: 'scrypt', ...kdfParams, salt: bytesToHex(Crypto.getRandomBytes(16)) },
    cipher: { name: 'aes-256-gcm', nonce: bytesToHex(Crypto.getRandomBytes(12)) },
  };
  const key = await deriveKey(password, head.kdf, opts.onProgress);
  const sealed = gcm(key, hexToBytes(head.cipher.nonce), header(head)).encrypt(utf8ToBytes(JSON.stringify(contents)));
  const envelope: Envelope = { ...head, data: bytesToHex(sealed) };
  return JSON.stringify(envelope);
}

/**
 * Checks that a picked file is a backup this app can open, before asking for
 * its password — so the wrong file gets "that's not a backup", not a password
 * prompt that can never succeed. Throws `BackupError` like `openBackup`.
 */
export function checkBackupFile(text: string): void {
  parseEnvelope(text);
}

function parseEnvelope(text: string): Envelope {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('notBackup');
  }
  const e = raw as Partial<Envelope> | null;
  if (!e || typeof e !== 'object' || e.format !== FORMAT) throw new BackupError('notBackup');
  if (typeof e.envelope !== 'number' || e.envelope > ENVELOPE_VERSION) throw new BackupError('tooNew');
  const { kdf, cipher, data } = e;
  if (
    !kdf ||
    kdf.name !== 'scrypt' ||
    typeof kdf.salt !== 'string' ||
    ![kdf.N, kdf.r, kdf.p].every((n) => Number.isInteger(n) && n > 0) ||
    // Refuses parameters that would hang or exhaust memory on a phone.
    kdf.N > 2 ** 20 ||
    kdf.r * kdf.p > 64 ||
    !cipher ||
    cipher.name !== 'aes-256-gcm' ||
    typeof cipher.nonce !== 'string' ||
    typeof data !== 'string'
  ) {
    throw new BackupError('damaged', 'backup: envelope');
  }
  return e as Envelope;
}

/**
 * Decrypts and checks a backup file. Throws `BackupError` — `notBackup`,
 * `tooNew`, `wrongPassword` (also for a tampered file: GCM can't tell the two
 * apart) or `damaged`.
 */
export async function openBackup(
  text: string,
  password: string,
  opts: { onProgress?: (p: number) => void } = {}
): Promise<BackupContents> {
  const e = parseEnvelope(text);
  const key = await deriveKey(password, e.kdf, opts.onProgress);
  let plain: Uint8Array;
  try {
    plain = gcm(key, hexToBytes(e.cipher.nonce), header(e)).decrypt(hexToBytes(e.data));
  } catch {
    throw new BackupError('wrongPassword');
  }
  return parseBackupContents(utf8Decode(plain));
}
