import { describe, expect, it } from 'vitest';
import { ageTip, ageWords } from '../src/client/ui/readingNotes';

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

  it('puts the age in a tooltip, and gives no tip when the age is not known', () => {
    expect(ageTip(3)).toBe('Taken just now. Things can change after they are measured.');
    expect(ageTip(185)).toBe('Taken 3 min ago in game time. Things can change after they are measured.');
    expect(ageTip(null)).toBeNull();
  });
});
