import { Role } from '@prisma/client';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

export interface SessionPolicy {
  accessTtl: string;
  refreshTtl: string;
  refreshMaxAgeMs: number;
  idleTtlSeconds: number;
  absoluteMaxMs: number;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * Role-based session lifetimes:
 * - SUPER_ADMIN: 10m access, 8h max refresh/absolute, 15m idle
 * - ORG_ADMIN / INSTRUCTOR: 10m access, 24h max refresh/absolute, 30m idle
 * - STUDENT: 15m access, 7d max refresh/absolute, 2h idle
 */
export function getSessionPolicy(role: Role): SessionPolicy {
  if (role === Role.SUPER_ADMIN) {
    return {
      accessTtl: '10m',
      refreshTtl: '8h',
      refreshMaxAgeMs: 8 * HOUR,
      idleTtlSeconds: 15 * 60,
      absoluteMaxMs: 8 * HOUR,
    };
  }
  if (role === Role.ORG_ADMIN || role === Role.INSTRUCTOR) {
    return {
      accessTtl: '10m',
      refreshTtl: '24h',
      refreshMaxAgeMs: 24 * HOUR,
      idleTtlSeconds: 30 * 60,
      absoluteMaxMs: 24 * HOUR,
    };
  }
  return {
    accessTtl: '15m',
    refreshTtl: '7d',
    refreshMaxAgeMs: 7 * DAY,
    idleTtlSeconds: 2 * 60 * 60,
    absoluteMaxMs: 7 * DAY,
  };
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function base32Decode(str: string): Buffer {
  const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function buildOtpAuthUri(email: string, secret: string, issuer = 'MERP Academy'): string {
  const encIssuer = encodeURIComponent(issuer);
  const encEmail = encodeURIComponent(email);
  return `otpauth://totp/${encIssuer}:${encEmail}?secret=${secret}&issuer=${encIssuer}&algorithm=SHA1&digits=6&period=30`;
}

/** Pure Node RFC 6238 TOTP code generator (6 digits, 30s period, HMAC-SHA1). */
export function generateTotpCode(secret: string, unixTimeSeconds = Math.floor(Date.now() / 1000)): string {
  const counter = Math.floor(unixTimeSeconds / 30);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const key = base32Decode(secret);
  const hmac = createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

/** Timing-safe TOTP verification allowing ±1 30s time step for clock skew. */
export function verifyTotpCode(
  secret: string,
  code: string,
  unixTimeSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const inputBuf = Buffer.from(normalized);

  for (const offset of [-30, 0, 30]) {
    const candidate = Buffer.from(generateTotpCode(secret, unixTimeSeconds + offset));
    if (inputBuf.length === candidate.length && timingSafeEqual(inputBuf, candidate)) {
      return true;
    }
  }
  return false;
}
