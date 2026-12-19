/**
 * Field-level encryption for the sensitive strings stored by the repositories
 * — person names/notes and date notes/answers (see `docs/01-analysis.md` §6.3,
 * "notes are the most sensitive data in the app").
 *
 * This is AES-256-CTR (via the pure-JS `aes-js`, so it needs no native crypto
 * module and works identically in Expo Go and on web) plus a keyed SHA-256
 * digest over ciphertext for tamper/corruption detection. It is a pragmatic
 * field-level scheme, not a vetted AEAD construction — there's no formal proof
 * against a determined adversary with local code execution, and the "MAC" is a
 * hash-then-key construction rather than real HMAC. What it does buy: a
 * plaintext person's name or a note never sits as a raw string in the SQLite
 * file or in a backup/export of it, and any bit-corruption is caught on read
 * rather than silently decrypted into garbage.
 *
 * The documented upgrade path (docs/01-analysis.md §8) is full-disk SQLCipher
 * via op-sqlite, which needs a dev client rather than Expo Go — worth doing
 * before a real release, tracked as a follow-up rather than blocking v1.
 */
import * as aesjs from 'aes-js';
import * as Crypto from 'expo-crypto';

import { getDataKey } from '../platform/secureKey';

const VERSION = 'v1';

/**
 * Stored data that can't be decrypted or doesn't hold together — the key and
 * the database no longer match (e.g. a restore that brought the database but
 * not the keystore), or the payload is damaged. Distinct from every other
 * failure on purpose: only this one means "there's nothing to retry", and it's
 * the only one that may ever lead to offering a wipe (see `OrbitData.corrupted`).
 */
export class CorruptDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CorruptDataError';
  }
}

/**
 * UTF-8 bytes → string. Not `aesjs.utils.utf8.fromBytes`: that one only knows
 * 1–3 byte sequences, so anything outside the Basic Multilingual Plane — every
 * emoji — came back as garbage ("😊" → "ߘꀀ"). Its `toBytes` (via encodeURI)
 * writes correct 4-byte UTF-8, so what's already stored decodes fine here.
 */
export function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const c = bytes[i];
    let cp: number;
    if (c < 0x80) {
      cp = c;
      i += 1;
    } else if (c < 0xe0) {
      cp = ((c & 0x1f) << 6) | (bytes[i + 1] & 0x3f);
      i += 2;
    } else if (c < 0xf0) {
      cp = ((c & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f);
      i += 3;
    } else {
      cp = ((c & 0x07) << 18) | ((bytes[i + 1] & 0x3f) << 12) | ((bytes[i + 2] & 0x3f) << 6) | (bytes[i + 3] & 0x3f);
      i += 4;
    }
    out += String.fromCodePoint(cp);
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  return aesjs.utils.hex.toBytes(hex);
}

async function sha256Hex(input: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input, {
    encoding: Crypto.CryptoEncoding.HEX,
  });
}

type Subkeys = { encKeyHex: string; macKeyHex: string };

/** Domain-separated subkeys from the one device key, so encrypt and authenticate never share key material. */
async function deriveSubkeys(masterKeyHex: string): Promise<Subkeys> {
  const [encKeyHex, macKeyHex] = await Promise.all([
    sha256Hex(`orbit:enc:${masterKeyHex}`),
    sha256Hex(`orbit:mac:${masterKeyHex}`),
  ]);
  return { encKeyHex, macKeyHex };
}

/**
 * Derived once per master key, not once per field (P1). A reload decrypts
 * every name, note and answer set — deriving both subkeys each time was two
 * extra native SHA-256 calls per field, ~2 000 per save at 300 dates. Keyed on
 * the master key, so a new key (after a reset) derives fresh subkeys; a failed
 * derivation isn't cached.
 */
let subkeyCache: { master: string; keys: Promise<Subkeys> } | null = null;

function subkeys(masterKeyHex: string): Promise<Subkeys> {
  if (subkeyCache?.master !== masterKeyHex) {
    const keys = deriveSubkeys(masterKeyHex);
    subkeyCache = { master: masterKeyHex, keys };
    keys.catch(() => {
      if (subkeyCache?.keys === keys) subkeyCache = null;
    });
  }
  return subkeyCache.keys;
}

function randomHex(byteLength: number): string {
  const bytes = Crypto.getRandomBytes(byteLength);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Encrypts a UTF-8 string. Returns a self-describing `v1:<ivHex>:<cipherHex>:<tagHex>` payload. */
export async function encryptField(plaintext: string): Promise<string> {
  const masterKeyHex = await getDataKey();
  const { encKeyHex, macKeyHex } = await subkeys(masterKeyHex);

  const ivHex = randomHex(16);
  const cipher = new aesjs.ModeOfOperation.ctr(hexToBytes(encKeyHex), new aesjs.Counter(hexToBytes(ivHex)));
  const cipherBytes = cipher.encrypt(aesjs.utils.utf8.toBytes(plaintext));
  const cipherHex = aesjs.utils.hex.fromBytes(cipherBytes);

  const tagHex = await sha256Hex(`${macKeyHex}:${ivHex}:${cipherHex}`);
  return `${VERSION}:${ivHex}:${cipherHex}:${tagHex}`;
}

/** Reverses `encryptField`. Throws if the payload is malformed or fails its integrity check. */
export async function decryptField(payload: string): Promise<string> {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new CorruptDataError('encrypted field: unrecognized payload format');
  }
  const [, ivHex, cipherHex, tagHex] = parts;

  const masterKeyHex = await getDataKey();
  const { encKeyHex, macKeyHex } = await subkeys(masterKeyHex);

  const expectedTag = await sha256Hex(`${macKeyHex}:${ivHex}:${cipherHex}`);
  if (expectedTag !== tagHex) {
    throw new CorruptDataError('encrypted field: integrity check failed (corrupted or tampered)');
  }

  const decipher = new aesjs.ModeOfOperation.ctr(hexToBytes(encKeyHex), new aesjs.Counter(hexToBytes(ivHex)));
  const plainBytes = decipher.decrypt(hexToBytes(cipherHex));
  return utf8Decode(plainBytes);
}

/** Encrypts, but passes `''` through untouched — most optional-note fields are empty. */
export async function encryptOptional(plaintext: string): Promise<string> {
  return plaintext === '' ? '' : encryptField(plaintext);
}

/** Reverses `encryptOptional`. */
export async function decryptOptional(payload: string): Promise<string> {
  return payload === '' ? '' : decryptField(payload);
}
