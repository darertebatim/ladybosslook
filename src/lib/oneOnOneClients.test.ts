import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { isClientCompleted, nextClientStatus, partitionOneOnOneClients } from './oneOnOneClients';

test('only a completed round counts as done', () => {
  assert.equal(isClientCompleted('completed'), true);
  assert.equal(isClientCompleted('active'), false);
  assert.equal(isClientCompleted('upcoming'), false);
});

test('toggling a client moves active to completed and back', () => {
  assert.equal(nextClientStatus('active'), 'completed');
  assert.equal(nextClientStatus('upcoming'), 'completed');
  assert.equal(nextClientStatus('completed'), 'active');
});

test('completed clients are grouped apart from the ones still working', () => {
  const rows = [
    { id: 'a', status: 'active' },
    { id: 'b', status: 'completed' },
    { id: 'c', status: 'upcoming' },
  ];
  const { active, completed } = partitionOneOnOneClients(rows);
  assert.deepEqual(active.map((r) => r.id), ['a', 'c']);
  assert.deepEqual(completed.map((r) => r.id), ['b']);
});
