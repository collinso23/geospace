// How the force lab's panels write a number: never a tiny one as 0.00.

import { describe, expect, it } from 'vitest';
import { fmt } from '../src/client/lab/fmt';

describe('lab numbers', () => {
  it('a tiny weight shows its first digits, not 0.00; ordinary and large numbers read as before', () => {
    expect(fmt(7.5e-7)).toBe('7.5e-7');
    expect(fmt(-0.004)).toBe('-4.0e-3');
    expect(fmt(0.0004, 3)).toBe('4.0e-4');
    expect(fmt(0)).toBe('0.00');
    expect(fmt(0.017)).toBe('0.02');
    expect(fmt(12.345, 1)).toBe('12.3');
    expect(fmt(27462.5)).toBe('2.75e+4');
  });
});
