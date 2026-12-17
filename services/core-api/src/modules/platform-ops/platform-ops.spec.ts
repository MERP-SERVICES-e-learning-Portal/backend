import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ApiKeysService } from './api-keys.service';
import { WebhooksService } from './webhooks.service';

describe('PlatformOps security primitives', () => {
  it('hashes API keys deterministically with SHA-256 hex', () => {
    const svc = new ApiKeysService({} as never);
    const hash1 = svc.hashKey('merp_live_abc123');
    const hash2 = svc.hashKey('merp_live_abc123');
    assert.equal(hash1.length, 64);
    assert.equal(hash1, hash2);
    assert.notEqual(hash1, svc.hashKey('merp_live_other'));
  });

  it('signs webhook payloads deterministically using HMAC-SHA256', () => {
    const svc = new WebhooksService({} as never, {} as never);
    const sig1 = svc.signPayload('whsec_test', '1700000000', '{"event":"course.completed"}');
    const sig2 = svc.signPayload('whsec_test', '1700000000', '{"event":"course.completed"}');
    assert.equal(sig1.length, 64);
    assert.equal(sig1, sig2);
    assert.notEqual(sig1, svc.signPayload('whsec_other', '1700000000', '{"event":"course.completed"}'));
  });
});
