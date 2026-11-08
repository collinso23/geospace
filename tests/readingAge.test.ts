import { describe, expect, it } from 'vitest';
import { ageWords } from '../src/client/ui/readingNotes';

describe('how old a reading is, in words', () => {
  it.each([
    [0, 'just now'],
    [9.9, 'just now'],
    [10, '10 s ago'],
    [59, '59 s ago'],
    [60, '1 min ago'],
    [3599, '59 min ago'],
    [3600, '1 h ago'],
    [3900, '1 h 5 min ago'],
  ])('%d s reads "%s"', (seconds, words) => {
    expect(ageWords(seconds)).toBe(words);
  });

  it('says nothing when the age is not known', () => {
    expect(ageWords(null)).toBe('');
  });
});
