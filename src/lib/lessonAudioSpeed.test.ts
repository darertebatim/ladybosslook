import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { nextLessonAudioSpeed } from './lessonAudioSpeed.ts';

test('audio lesson speed cycles through the available rates and returns to normal', () => {
  let speed = 1;
  for (const expected of [1.25, 1.5, 1.75, 2, 0.75, 1]) {
    speed = nextLessonAudioSpeed(speed);
    assert.equal(speed, expected);
  }
});