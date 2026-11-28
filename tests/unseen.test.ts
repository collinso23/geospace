// The fix on something unseen (build order step 9b): the rules' deduction from the player's own
// soundings alone. Two soundings whose lines cross fix a place and a weight; another that agrees
// confirms it; a push names Nullspace, or a sighting of negative weight nobody has found (build order
// step 10a, Part 4); soundings that don't fit one mass disagree.

import { describe, expect, it } from 'vitest';
import { LAWS_01 } from '../src/content/sector01';
import type { Sounding, Vec3 } from '../src/shared/protocol';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { len3, sub3 } from '../src/sim/math/vec';
import { UNSEEN, findUnseen, nameUnweighed, pullFrom } from '../src/sim/unseen';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

const SIGMA = 0.0003;
/** A sounding at `pos` of whatever `pulls` give there, as the Gravimeter would read it (no noise). */
function sounding(n: number, second: number, pos: Vec3, pulls: [Vec3, number][], unweighed: string[] = []): Sounding {
  const residual = pulls.reduce<Vec3>((sum, [at, k]) => pullFrom(at, k, pos).map((x, i) => x + sum[i]) as Vec3, [0, 0, 0]);
  const size = len3(residual);
  return { id: `snd-${n}`, tick: second * 10, unitId: 'gm-1', pos, seconds: 10, residual, size, sigma: SIGMA, unexplained: size >= 2 * SIGMA, weighed: [], unweighed };
}
const HERE: Vec3 = [100, 0, -200];
const AROUND: Vec3[] = [[700, 0, -200], [-200, 0, 320], [-200, 0, -720]];

describe('the fix, from soundings alone', () => {
  it('two soundings whose lines cross fix a body that pushes: its place, its weight, and Nullspace named only once a third agrees', () => {
    const push: [Vec3, number] = [HERE, -13000];
    const two = findUnseen([sounding(1, 0, AROUND[0], [push]), sounding(2, 40, AROUND[1], [push])], 1);
    expect(two).toHaveLength(1);
    expect(two[0]).toMatchObject({ id: 'unseen-1', tier: 'fix', pushes: true, soundingIds: ['snd-1', 'snd-2'] });
    expect(len3(sub3(two[0].pos!, HERE))).toBeLessThan(1);
    expect(Math.abs(two[0].weight! - 13000) / 13000).toBeLessThan(0.01);
    expect(two[0].text).toMatch(/^Two soundings cross: something unseen, about 13,000 \(.*\), pushes from there\. If a third sounding agrees, it is a body in Nullspace, or a sighting of negative weight nobody has found\.$/);
    const three = findUnseen([sounding(1, 0, AROUND[0], [push]), sounding(2, 40, AROUND[1], [push]), sounding(3, 80, AROUND[2], [push])], 1);
    expect(three[0].tier).toBe('confirmed');
    expect(three[0].text).toMatch(/^Three soundings agree: something unseen, about 13,000 \(.*\), pushes from there: a body in Nullspace, or a sighting of negative weight nobody has found\. A ship sent there finds it if it is in our space\.$/);
  });

  it('one that pulls is a sighting nobody has found', () => {
    const pull: [Vec3, number] = [HERE, 9000];
    const [f] = findUnseen(AROUND.map((p, i) => sounding(i + 1, 40 * i, p, [pull])), 1);
    expect(f).toMatchObject({ tier: 'confirmed', pushes: false });
    expect(len3(sub3(f.pos!, HERE))).toBeLessThan(1);
    expect(f.text).toMatch(/pulls from there: a sighting nobody has found yet\. Look there\.$/);
  });

  it('its ± grows with the time its soundings span, since what they read may have moved', () => {
    const push: [Vec3, number] = [HERE, -13000];
    const quick = findUnseen([sounding(1, 0, AROUND[0], [push]), sounding(2, 30, AROUND[1], [push])], 1)[0];
    const slow = findUnseen([sounding(1, 0, AROUND[0], [push]), sounding(2, 150, AROUND[1], [push])], 1)[0];
    expect(slow.posError!).toBeGreaterThan(quick.posError!);
    expect(slow.posError!).toBeGreaterThanOrEqual(UNSEEN.drift * 150);
  });

  it('soundings that don’t fit one mass disagree: one pointing toward and one away, or another that doesn’t match', () => {
    const toward = sounding(1, 0, AROUND[0], [[HERE, 9000]]);
    const away = sounding(2, 40, AROUND[1], [[HERE, -9000]]);
    expect(findUnseen([toward, away], 1)[0]).toMatchObject({ tier: 'disagree' });
    expect(findUnseen([toward, away], 1)[0].pos).toBeUndefined();
    const push: [Vec3, number] = [HERE, -13000];
    const odd = sounding(3, 80, AROUND[2], [push, [[-200, 0, -1000], 20000]]);
    const [f] = findUnseen([sounding(1, 0, AROUND[0], [push]), sounding(2, 40, AROUND[1], [push]), odd], 1);
    expect(f.tier).toBe('disagree');
    expect(f.text).toMatch(/^The soundings disagree: more than one unseen mass, or it moved between them/);
  });

  it('lines too near parallel fix nothing; soundings far apart in time are read apart; explained ones fix nothing', () => {
    const push: [Vec3, number] = [HERE, -13000];
    expect(findUnseen([sounding(1, 0, [900, 0, -200], [push]), sounding(2, 20, [900, 0, -150], [push])], 1)).toEqual([]);
    expect(findUnseen([sounding(1, 0, AROUND[0], [push]), sounding(2, UNSEEN.window + 1, AROUND[1], [push])], 1)).toEqual([]);
    expect(findUnseen([sounding(1, 0, AROUND[0], [[HERE, -1]]), sounding(2, 40, AROUND[1], [[HERE, -1]])], 1)).toEqual([]);
  });

  it('says which sightings weren’t weighed, once the world names them', () => {
    const push: [Vec3, number] = [HERE, -13000];
    const [f] = findUnseen([sounding(1, 0, AROUND[0], [push], ['an-a']), sounding(2, 40, AROUND[1], [push])], 1);
    expect(f.unweighed).toEqual(['an-a']);
    expect(nameUnweighed(f.text, ['Anomaly α'])).toMatch(/Anomaly α wasn't weighed, so its pull is in this too: weigh them, and sense again\.$/);
  });
});

describe('the fix in a world', () => {
  it('three soundings round a hidden body: a confirmed push in the view, named Nullspace, with the field notes it unlocks, and nothing hidden in it', () => {
    const hidden: AnomalyDef = { id: 'null-h', generator: 'ringFlow', params: { N: 5, F: 8.5 }, pos: HERE, radius: 34, layer: 'null' };
    const sector: SectorDef = { id: 'fix', name: 'Fix', seed: 'fix', radius: 1400, landmarks: [], laws: LAWS_01, anomalies: [hidden], units: [{ id: 'gm-1', kind: 'gravimeter', name: 'Gravimeter', pos: AROUND[0] }] };
    const w = new World(sector);
    w.step();
    for (const p of AROUND) {
      const n = w.soundings.length;
      expect(w.submit({ type: 'sense', unitId: 'gm-1', target: p })).toEqual({ ok: true });
      for (let i = 0; i < 3000 && w.soundings.length === n; i++) w.step();
    }
    const [f] = buildSnapshot(w, 1).unseen;
    expect(f).toMatchObject({ id: 'unseen-1', tier: 'confirmed', pushes: true });
    expect(len3(sub3(f.pos!, w.anomaly('null-h')!.pos))).toBeLessThanOrEqual(f.posError!);
    expect(Math.abs(f.weight! - w.anomaly('null-h')!.mass)).toBeLessThanOrEqual(f.weightError!);
    expect(JSON.stringify(f)).not.toContain('null-h');
    expect(w.fieldNotes.map((n) => n.id)).toEqual(expect.arrayContaining(['sense-1', 'nullspace-1']));
    const said = w.events.filter((e) => e.type === 'unseen').map((e) => e.text);
    expect(said[0]).toMatch(/^Unseen: Two soundings cross/);
    expect(said.at(-1)).toMatch(/^Unseen: Three soundings agree: something unseen, .*: a body in Nullspace, or a sighting of negative weight/);
  });
});
