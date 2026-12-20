import assert from 'node:assert/strict';
import test from 'node:test';
import { Role } from '@prisma/client';
import {
  buildOtpAuthUri,
  generateTotpCode,
  generateTotpSecret,
  getSessionPolicy,
  verifyTotpCode,
} from './session-security';

test('getSessionPolicy enforces stricter TTLs for privileged roles', () => {
  const superAdmin = getSessionPolicy(Role.SUPER_ADMIN);
  const orgAdmin = getSessionPolicy(Role.ORG_ADMIN);
  const instructor = getSessionPolicy(Role.INSTRUCTOR);
  const student = getSessionPolicy(Role.STUDENT);

  assert.equal(superAdmin.refreshTtl, '8h');
  assert.equal(orgAdmin.refreshTtl, '24h');
  assert.equal(instructor.refreshTtl, '24h');
  assert.equal(student.refreshTtl, '7d');
  assert.ok(superAdmin.idleTtlSeconds < orgAdmin.idleTtlSeconds);
  assert.ok(orgAdmin.idleTtlSeconds < student.idleTtlSeconds);
  assert.ok(superAdmin.absoluteMaxMs < orgAdmin.absoluteMaxMs);
  assert.ok(orgAdmin.absoluteMaxMs < student.absoluteMaxMs);
});

test('TOTP generates valid RFC 6238 codes with ±30s skew tolerance', () => {
  const secret = generateTotpSecret();
  const uri = buildOtpAuthUri('admin@merp.local', secret);
  assert.ok(uri.startsWith('otpauth://totp/'));

  const now = 1_760_000_000;
  const code = generateTotpCode(secret, now);
  assert.match(code, /^\d{6}$/);
  assert.equal(verifyTotpCode(secret, code, now), true);
  assert.equal(verifyTotpCode(secret, code, now + 30), true);
  assert.equal(verifyTotpCode(secret, code, now - 30), true);
  assert.equal(verifyTotpCode(secret, code, now + 120), false);
  assert.equal(verifyTotpCode(secret, '000000', now), false);
});
