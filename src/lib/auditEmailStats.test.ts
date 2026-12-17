import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { summarizeAuditEmailStats, summarizeAuditEmailStatsByVersion } from './auditEmailStats.ts';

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

test('each email version has its own numbers, and an application counts for the last version received before it', () => {
  const v1 = 'audit2027_offer';
  const v2 = 'audit2027_offer_v2';
  const stats = summarizeAuditEmailStatsByVersion([
    { campaign: v1, event_type: 'sent', recipient: 'both@example.com', occurred_at: '2026-12-16T10:00:00Z' },
    { campaign: v1, event_type: 'opened', recipient: 'both@example.com', occurred_at: '2026-12-16T10:05:00Z' },
    { campaign: v2, event_type: 'sent', recipient: 'both@example.com', occurred_at: '2026-12-17T10:00:00Z' },
    { campaign: v2, event_type: 'clicked', recipient: 'both@example.com', occurred_at: '2026-12-17T10:05:00Z' },
    { campaign: v1, event_type: 'sent', recipient: 'early@example.com', occurred_at: '2026-12-16T10:00:00Z' },
    { campaign: v2, event_type: 'sent', recipient: 'early@example.com', occurred_at: '2026-12-17T10:00:00Z' },
    { campaign: v1, event_type: 'sent', recipient: 'onlyfirst@example.com', occurred_at: '2026-12-16T10:00:00Z' },
    { campaign: 'audit2027_offer_test', event_type: 'sent', recipient: 'test@example.com', occurred_at: '2026-12-16T10:00:00Z' },
  ], [
    { email: 'both@example.com', submitted_at: '2026-12-17T11:00:00Z' },
    { email: 'early@example.com', submitted_at: '2026-12-16T12:00:00Z' },
    { email: 'onlyfirst@example.com', submitted_at: '2026-12-18T12:00:00Z' },
  ]);
  assert.deepEqual(stats.v1, { sent: 3, delivered: 0, opened: 1, clicked: 0, applications: 2 });
  assert.deepEqual(stats.v2, { sent: 2, delivered: 0, opened: 0, clicked: 1, applications: 1 });
});

test('after a version is sent again, a later application counts for that re-sent version', () => {
  const stats = summarizeAuditEmailStatsByVersion([
    { campaign: 'audit2027_offer', event_type: 'sent', recipient: 'p@example.com', occurred_at: '2026-12-16T10:00:00Z' },
    { campaign: 'audit2027_offer_v2', event_type: 'sent', recipient: 'p@example.com', occurred_at: '2026-12-17T10:00:00Z' },
    { campaign: 'audit2027_offer', event_type: 'sent', recipient: 'p@example.com', occurred_at: '2026-12-18T10:00:00Z' },
  ], [{ email: 'p@example.com', submitted_at: '2026-12-19T10:00:00Z' }]);
  assert.equal(stats.v1.applications, 1);
  assert.equal(stats.v2.applications, 0);
});
