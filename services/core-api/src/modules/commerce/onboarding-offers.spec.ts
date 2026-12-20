import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateTemporaryPassword,
  sanitizeEmailPart,
} from '../auth/identity-provisioning.service';
import { computeSpeedDiscountPct, hashOfferToken } from './personalized-offers.service';

test('sanitizeEmailPart cleans spaces, accents, and special characters', () => {
  assert.equal(sanitizeEmailPart('  José-María '), 'josemaria');
  assert.equal(sanitizeEmailPart('O’Connor!'), 'oconnor');
});

test('generateTemporaryPassword meets full complexity rules', () => {
  const pw = generateTemporaryPassword();
  assert.ok(pw.length >= 12);
  assert.match(pw, /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/);
});

test('computeSpeedDiscountPct enforces 15% / 10% / 5% floor tiers', () => {
  assert.equal(computeSpeedDiscountPct(1), 15);
  assert.equal(computeSpeedDiscountPct(24), 15);
  assert.equal(computeSpeedDiscountPct(48), 10);
  assert.equal(computeSpeedDiscountPct(72), 10);
  assert.equal(computeSpeedDiscountPct(120), 5);
  assert.equal(computeSpeedDiscountPct(1000), 5);
});

test('hashOfferToken produces deterministic SHA-256 hex', () => {
  const a = hashOfferToken('abc123');
  const b = hashOfferToken('  abc123  ');
  assert.equal(a, b);
  assert.equal(a.length, 64);
});
