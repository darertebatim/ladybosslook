import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Execute the real hooks' query functions without React or a live database.
function loadHook(file: string, rows: Record<string, any[]>) {
  const user = { id: 'current-user' };
  const calls: { table: string; filters: [string, unknown][] }[] = [];
  const supabase = {
    from(table: string) {
      const call = { table, filters: [] as [string, unknown][] };
      calls.push(call);
      const query: any = {
        select: () => query,
        eq: (column: string, value: unknown) => { call.filters.push([column, value]); return query; },
        in: () => query,
        order: () => query,
        then(resolve: any) {
          return Promise.resolve({
            data: (rows[table] || []).filter(row => call.filters.every(([key, value]) => row[key] === value)),
            error: null,
          }).then(resolve);
        },
      };
      return query;
    },
  };
  const output = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports: any = {};
  new Function('require', 'exports', output)((name: string) => {
    if (name === '@tanstack/react-query') return { useQuery: (options: any) => options };
    if (name === '@/integrations/supabase/client') return { supabase };
    if (name === '@/hooks/useAuth') return { useAuth: () => ({ user }) };
    if (name === '@/lib/streakActivity') return {};
    throw new Error(`Unexpected dependency: ${name}`);
  }, exports);
  return { exports, calls };
}

test('learner progress ignores other students even when an admin can read their rows', async () => {
  const { exports, calls } = loadHook('./useLearn.ts', {
    learn_lesson_progress: [{ user_id: 'another-student', lesson_id: 'omt-1' }],
  });
  const result = await exports.useLearnProgress().queryFn();
  assert.equal(result.size, 0);
  assert.deepEqual(calls[0].filters, [['user_id', 'current-user']]);
});

test('learner progress includes the signed-in student’s own completions', async () => {
  const { exports } = loadHook('./useLearn.ts', {
    learn_lesson_progress: [
      { user_id: 'current-user', lesson_id: 'omt-1' },
      { user_id: 'another-student', lesson_id: 'omt-2' },
    ],
  });
  assert.deepEqual([...await exports.useLearnProgress().queryFn()], ['omt-1']);
});

test('program course cards scope both enrollment and completion to the signed-in student', async () => {
  const { exports, calls } = loadHook('./useMyProgramCourses.ts', {
    course_enrollments: [{ user_id: 'another-student', status: 'active', program_slug: 'other', round_id: 'other-round' }],
    learn_courses: [{ id: 'omt', title: 'OMT', show_on_player: true, is_published: true }],
    learn_modules: [{ id: 'module', course_id: 'omt', is_published: true }],
    learn_lessons: [{ id: 'omt-1', module_id: 'module', is_published: true }],
    learn_lesson_progress: [{ user_id: 'another-student', lesson_id: 'omt-1' }],
  });
  const result = await exports.useMyProgramCourses().queryFn();
  assert.equal(result[0].completedLessons, 0);
  assert.equal(result[0].source, 'shared');
  for (const table of ['course_enrollments', 'learn_lesson_progress']) {
    assert.ok(calls.find(call => call.table === table)?.filters.some(([key, value]) => key === 'user_id' && value === 'current-user'));
  }
});