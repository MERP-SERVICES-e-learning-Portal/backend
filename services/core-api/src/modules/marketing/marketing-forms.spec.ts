import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FormsService } from '../forms/forms.service';
import { DocumentParserService } from './document-parser.service';

describe('DocumentParserService', () => {
  it('extracts and deduplicates emails from CSV/text buffers', async () => {
    const parser = new DocumentParserService();
    const csv = Buffer.from(
      'Name,Email\nAlice,Alice@Example.com\nBob,bob@merp.io\nDup,alice@example.com\n',
      'utf8',
    );
    const res = await parser.parseBuffer(csv, 'contacts.csv', 'text/csv');
    assert.deepEqual(res.emails, ['alice@example.com', 'bob@merp.io']);
  });
});

describe('FormsService validation', () => {
  it('enforces required fields and accepts complete submissions', () => {
    const svc = new FormsService({} as never, {} as never);
    const fields = [
      { id: 'org', label: 'Organization', type: 'text' as const, required: true },
      { id: 'notes', label: 'Notes', type: 'textarea' as const, required: false },
    ];
    assert.throws(() => svc.validateAnswers(fields, { notes: 'hi' }), /Organization/);
    assert.doesNotThrow(() => svc.validateAnswers(fields, { org: 'MERP' }));
  });
});
