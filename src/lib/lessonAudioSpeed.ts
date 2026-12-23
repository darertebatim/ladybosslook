export const LESSON_AUDIO_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function nextLessonAudioSpeed(current: number): number {
  return LESSON_AUDIO_SPEEDS[(LESSON_AUDIO_SPEEDS.indexOf(current as typeof LESSON_AUDIO_SPEEDS[number]) + 1) % LESSON_AUDIO_SPEEDS.length];
}