import { describe, expect, it } from 'vitest';
import {
  CONFIG,
  createGame,
  createStormGame,
  startHold,
  releaseHold,
  tick,
  computeScore,
  stormWind,
  isGreyTurn,
  startLevel,
} from './logic';

describe('storm mode', () => {
  it('creates a playing storm state with level config', () => {
    const g = createStormGame(CONFIG);
    expect(g.storm).toBe(true);
    expect(g.phase).toBe('playing');
    expect(g.span).toBe(startLevel(CONFIG).span);
  });

  it('wind fluctuates over time and is zero in normal mode', () => {
    expect(stormWind(0)).toBe(0);
    expect(stormWind(1)).not.toBeCloseTo(stormWind(2));
    const normal = tick(CONFIG, createGame(CONFIG), 0.5);
    expect(normal.wind).toBe(0);
    const storm = tick(CONFIG, createStormGame(CONFIG), 0.5);
    expect(Math.abs(storm.wind)).toBeGreaterThan(0);
  });

  it('wind shifts falling slab in storm but not in normal mode', () => {
    const stormStart = startHold(CONFIG, { ...createStormGame(CONFIG), time: 4 });
    const normalStart = startHold(CONFIG, { ...createGame(CONFIG), time: 4 });
    let g = stormStart;
    let n = normalStart;
    for (let i = 0; i < 60; i += 1) {
      g = tick(CONFIG, g, 1 / 120);
      n = tick(CONFIG, n, 1 / 120);
    }
    const expected = Math.min(CONFIG.maxY, normalStart.activeY + CONFIG.dropSpeed * 0.5);
    expect(n.activeY).toBeCloseTo(expected, 1);
    expect(g.activeY).not.toBeCloseTo(n.activeY, 3);
  });

  it('every 6th slab turns grey and scores extra', () => {
    let g = createStormGame(CONFIG);
    expect(isGreyTurn(g)).toBe(false);
    g = startHold(CONFIG, g);
    g = releaseHold(CONFIG, { ...g, activeY: g.goal });
    expect(g.slabs[0]!.grey).toBeUndefined();
    let greyCount = 0;
    for (let i = 1; i < 6; i += 1) {
      g = startHold(CONFIG, g);
      const grey = isGreyTurn(g);
      g = releaseHold(CONFIG, { ...g, activeY: g.goal });
      if (grey) greyCount += 1;
    }
    expect(greyCount).toBe(1);
    expect(g.slabs.filter((s) => s.grey)).toHaveLength(1);
    expect(computeScore(g)).toBe(g.slabs.length * 10 + 15);
  });

  it('normal mode has no grey slabs and keeps base score', () => {
    let g = createGame(CONFIG);
    g = startHold(CONFIG, g);
    g = releaseHold(CONFIG, { ...g, activeY: g.goal });
    expect(g.slabs[0]!.grey).toBeUndefined();
    expect(computeScore(g)).toBe(10);
  });
});
