import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { BOTTLENECK_LABELS, bottleneckText } from './labels.ts';
import { AUDIT_BOTTLENECK_OPTIONS } from '../../../src/lib/audit2027.ts';

test('confirmation email uses exactly the bottleneck choices the form offers', () => {
  assert.deepEqual(BOTTLENECK_LABELS, Object.fromEntries(AUDIT_BOTTLENECK_OPTIONS.map((o) => [o.value, o.fa])));
});

test('only known bottleneck choices reach the email', () => {
  assert.equal(bottleneckText(['capacity', 'buy my product http://spam', 'capacity', 'other']), `${BOTTLENECK_LABELS.capacity}\n${BOTTLENECK_LABELS.other}`);
  assert.equal(bottleneckText('free text'), '');
});
