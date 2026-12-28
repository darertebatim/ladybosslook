import assert from 'node:assert/strict';
import test from 'node:test';

// Read-only integration checks. Run with bun --env-file=.env test this-file.
async function publicRounds(filter: string) {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  assert.ok(url && key, 'The project URL and publishable key must be configured');
  const response = await fetch(`${url}/rest/v1/program_rounds?select=id&${filter}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  assert.equal(response.status, 200, 'The public round lookup must succeed');
  return response.json() as Promise<{ id: string }[]>;
}

test('anonymous visitors cannot read the six new private mentoring cards', async () => {
  const rows = await publicRounds('program_slug=eq.weeklymentoring&is_one_on_one=eq.true');
  assert.deepEqual(rows, []);
});

test('the existing shared mentoring round remains publicly readable', async () => {
  const rows = await publicRounds('id=eq.02187447-a6e4-4905-8d38-587f7bf51089');
  assert.deepEqual(rows, [{ id: '02187447-a6e4-4905-8d38-587f7bf51089' }]);
});