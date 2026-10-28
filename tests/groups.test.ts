import { describe, expect, it } from 'vitest';
import { ControlGroups, MAX_GROUP_SIZE } from '../src/client/input/groups';

const ids = (n: number, prefix = 'u') => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

describe('control groups', () => {
  it('set replaces a group; add merges into it', () => {
    const g = new ControlGroups();
    expect(g.set(1, ['a', 'b']).ok).toBe(true);
    expect(g.set(1, ['c']).ok).toBe(true);
    expect(g.members(1)).toEqual(['c']);
    const r = g.add(1, ['a', 'c']);
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/Added 1 ship to group 1/);
    expect(g.members(1)).toEqual(['c', 'a']);
  });

  it('refuses to go over the cap, and leaves the group as it was', () => {
    const g = new ControlGroups();
    const tooMany = g.set(2, ids(MAX_GROUP_SIZE + 1));
    expect(tooMany.ok).toBe(false);
    expect(tooMany.message).toMatch(new RegExp(`up to ${MAX_GROUP_SIZE}`));
    expect(g.members(2)).toEqual([]);
    expect(g.set(2, ids(MAX_GROUP_SIZE - 1)).ok).toBe(true);
    expect(g.add(2, ['x', 'y']).ok).toBe(false);
    expect(g.members(2)).toHaveLength(MAX_GROUP_SIZE - 1);
    expect(g.add(2, ['x']).ok).toBe(true);
  });

  it('a ship can be in several groups; recalled groups drop ships that no longer exist', () => {
    const g = new ControlGroups();
    g.set(1, ['a', 'b']);
    g.set(3, ['b']);
    expect(g.groupsOf('b')).toEqual([1, 3]);
    expect(g.members(1, new Set(['b']))).toEqual(['b']);
  });

  it('remove takes ships out, and an emptied group is gone', () => {
    const g = new ControlGroups();
    g.set(5, ['a', 'b']);
    expect(g.remove(5, ['b', 'z']).message).toMatch(/Removed 1 ship from group 5 \(1 left\)/);
    expect(g.members(5)).toEqual(['a']);
    expect(g.remove(5, ['z']).message).toMatch(/None of the selection/);
    expect(g.remove(5, ['a']).message).toMatch(/group 5 is empty/);
    expect(g.groupsOf('a')).toEqual([]);
  });

  it('an empty selection changes nothing', () => {
    const g = new ControlGroups();
    g.set(4, ['a']);
    expect(g.set(4, []).ok).toBe(false);
    expect(g.members(4)).toEqual(['a']);
  });
});
