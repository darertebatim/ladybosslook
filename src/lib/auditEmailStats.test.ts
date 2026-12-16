import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { summarizeAuditEmailStats } from './auditEmailStats.ts';

test('email funnel counts each recipient once and ignores unsent queue claims', () => {
  const stats = summarizeAuditEmailStats([
    { event_type: 'queued', recipient: 'queued@example.com', occurred_at: '2026-12-16T10:00:00Z' },
    { event_type: 'sent', recipient: 'One@Example.com', occurred_at: '2026-12-16T10:00:00Z' },
    { event_type: 'sent', recipient: 'one@example.com', occurred_at: '2026-12-16T10:00:01Z' },
    { event_type: 'delivered', recipient: 'one@example.com', occurred_at: '2026-12-16T10:01:00Z' },
    { event_type: 'opened', recipient: 'one@example.com', occurred_at: '2026-12-16T10:02:00Z' },
    { event_type: 'opened', recipient: 'one@example.com', occurred_at: '2026-12-16T10:03:00Z' },
    { event_type: 'clicked', recipient: 'one@example.com', occurred_at: '2026-12-16T10:04:00Z' },
  ], []);
  assert.deepEqual(stats, { sent: 1, delivered: 1, opened: 1, clicked: 1, applications: 0 });
});

test('a downstream event proves sending even when the sent webhook is absent', () => {
  const stats = summarizeAuditEmailStats([
    { event_type: 'delivered', recipient: 'person@example.com', occurred_at: '2026-12-16T10:00:00Z' },
  ], []);
  assert.equal(stats.sent, 1);
  assert.equal(stats.delivered, 1);
});

test('filled up counts only emailed people whose application came after the offer', () => {
  const stats = summarizeAuditEmailStats([
    { event_type: 'sent', recipient: 'before@example.com', occurred_at: '2026-12-16T10:00:00Z' },
    { event_type: 'sent', recipient: 'after@example.com', occurred_at: '2026-12-16T10:00:00Z' },
  ], [
    { email: 'before@example.com', submitted_at: '2026-12-15T10:00:00Z' },
    { email: 'After@Example.com', submitted_at: '2026-12-16T11:00:00Z' },
    { email: 'after@example.com', submitted_at: '2026-12-16T12:00:00Z' },
    { email: 'direct@example.com', submitted_at: '2026-12-16T11:00:00Z' },
  ]);
  assert.equal(stats.applications, 1);
});
