import { describe, expect, it } from 'vitest';
import {
  CONFIG,
  createGame,
  createState,
  curvePoints,
  goalFor,
  maxSlope,
  releaseHold,
  startHold,
  tick,
  waveLevel,
  springAccel,
  stepSway,
  startLevel,
  applyStartLevel,
  generateRunLevel,
  archTilt,
  generateLevel,
  levelSpan,
  levelSeed,
  computeScore,
  type GameState,
} from './logic';

function settleAt(y: number) {
  let g = createGame(CONFIG);
  g = startHold(CONFIG, g);
  g = { ...g, activeY: y };
  return releaseHold(CONFIG, g);
}

describe('logic', () => {
  it('starts in menu and creates a playing game', () => {
    expect(createState(CONFIG, 'menu').phase).toBe('menu');
    const g = createGame(CONFIG);
    expect(g.phase).toBe('playing');
    expect(g.slabs).toHaveLength(0);
  });

  it('wave sweeps down inside [0,1]', () => {
    expect(waveLevel(0, CONFIG.wavePeriod)).toBe(0);
    expect(waveLevel(CONFIG.wavePeriod / 2, CONFIG.wavePeriod)).toBe(0.5);
    expect(waveLevel(CONFIG.wavePeriod, CONFIG.wavePeriod)).toBeCloseTo(0, 5);
    expect(waveLevel(CONFIG.wavePeriod * 0.9, CONFIG.wavePeriod)).toBeGreaterThan(0.9);
  });

  it('hold lowers active slab and release fixes it', () => {
    let g = startHold(CONFIG, createGame(CONFIG));
    expect(g.activeSide).toBe('left');
    const y0 = g.activeY;
    g = tick(CONFIG, g, 0.5);
    expect(g.activeY).toBeGreaterThan(y0);
    g = releaseHold(CONFIG, g);
    expect(g.slabs).toHaveLength(1);
    expect(g.activeSide).toBeNull();
    expect(g.phase).toBe('playing');
  });

  it('does not exceed max drop', () => {
    let g = startHold(CONFIG, createGame(CONFIG));
    g = tick(CONFIG, g, 100);
    expect(g.activeY).toBe(CONFIG.maxY);
  });

  it('alternates sides by balance', () => {
    let g = startHold(CONFIG, createGame(CONFIG));
    g = releaseHold(CONFIG, { ...g, activeY: CONFIG.maxY });
    g = startHold(CONFIG, g);
    expect(g.activeSide).toBe('right');
  });

  it('loses on steep break', () => {
    const g = settleAt(CONFIG.maxY - 50);
    expect(g.phase).toBe('lost');
  });

  it('stays playing on gentle placement', () => {
    const g = settleAt(goalFor(CONFIG, 0));
    expect(g.phase).toBe('playing');
  });

  it('wins after enough slabs', () => {
    let g = createGame(CONFIG);
    for (let i = 0; i < CONFIG.slabsToWin; i += 1) {
      g = startHold(CONFIG, g);
      const index = g.slabs.length;
      const side = g.activeSide!;
      const sameSide = g.slabs.filter((s) => s.side === side).length;
      g = releaseHold(CONFIG, { ...g, activeY: goalFor(CONFIG, sameSide) });
      void index;
    }
    expect(g.phase).toBe('won');
    expect(g.slabs).toHaveLength(CONFIG.slabsToWin);
  });

  it('arch tilt keeps a small bounded sway', () => {
    const g = createGame(CONFIG);
    const a = archTilt(g, 0.1);
    const b = archTilt(g, 0.5);
    expect(Math.abs(a)).toBeGreaterThan(0);
    expect(a).not.toBeCloseTo(b);
    const heavy: GameState = { ...g, sway: 100 };
    expect(Math.abs(archTilt(heavy, 0.3))).toBeLessThanOrEqual(0.35);
  });

  it('curve exposes pillar anchor points', () => {
    const g = createGame(CONFIG);
    const pts = curvePoints(CONFIG, g);
    expect(pts.some((p) => p.x === CONFIG.pillarX)).toBe(true);
    expect(maxSlope(CONFIG, g)).toBe(0);
  });
});

describe('spring & cargo physics', () => {
  it('spring force pulls sway back to rest', () => {
    expect(springAccel(0, 0, 0)).toBe(0);
    expect(springAccel(1, 0, 0)).toBeLessThan(0);
    expect(springAccel(-1, 0, 0)).toBeGreaterThan(0);
  });

  it('cargo pulls arch to its side', () => {
    const g = createGame(CONFIG);
    const left = stepSway(g, 0, 0.016, 0, { side: 'left', offset: 0.5 });
    expect(left.velocity).toBeLessThan(0);
    const right = stepSway(g, 0, 0.016, 0, { side: 'right', offset: 0.5 });
    expect(right.velocity).toBeGreaterThan(0);
  });

  it('damped sway settles to zero', () => {
    let state: GameState = { ...createGame(CONFIG), sway: 1 };
    let v = 0;
    for (let i = 0; i < 600; i += 1) {
      const res = stepSway(state, v, 1 / 60, 0);
      state = { ...state, sway: res.sway };
      v = res.velocity;
    }
    expect(Math.abs(state.sway)).toBeLessThan(0.05);
  });

  it('start level has slabs and a cargo load', () => {
    const level = startLevel(CONFIG);
    expect(level.slabs.length).toBeGreaterThan(0);
    expect(level.cargo.side).toBe('left');
    const g = applyStartLevel(CONFIG, createGame(CONFIG));
    expect(g.slabs).toHaveLength(level.slabs.length);
    expect(g.phase).toBe('playing');
  });
});

describe('procedural levels', () => {
  it('grows span with level and clamps at max', () => {
    expect(levelSpan(CONFIG, 1)).toBe(CONFIG.baseSpan);
    expect(levelSpan(CONFIG, 2)).toBeGreaterThan(levelSpan(CONFIG, 1));
    expect(levelSpan(CONFIG, 100)).toBe(CONFIG.maxSpan);
  });

  it('is deterministic for same level and seed', () => {
    const a = generateLevel(CONFIG, 3, 7);
    const b = generateLevel(CONFIG, 3, 7);
    expect(a).toEqual(b);
    expect(a.level).toBe(3);
    expect(a.span).toBe(levelSpan(CONFIG, 3));
    expect(a.cargo.offset).toBeGreaterThanOrEqual(0.2);
    expect(a.cargo.offset).toBeLessThanOrEqual(1);
  });

  it('varies cargo and seed between levels', () => {
    const sides = new Set(
      [1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => generateLevel(CONFIG, lvl, 1).cargo.side),
    );
    expect(sides.size).toBeGreaterThan(1);
    expect(levelSeed(2, 1)).not.toBe(levelSeed(1, 1));
  });

  it('applyStartLevel applies span and level', () => {
    const g = applyStartLevel(CONFIG, createGame(CONFIG), 4, 2);
    expect(g.level).toBe(4);
    expect(g.span).toBe(levelSpan(CONFIG, 4));
    expect(g.cargo).not.toBeNull();
    const arch = curvePoints({ ...CONFIG, span: g.span }, g);
    expect(arch.some((p) => p.x === CONFIG.pillarX + g.span)).toBe(true);
  });

  it('generateRunLevel starts a fresh run with level settings', () => {
    const g = generateRunLevel(CONFIG, createGame(CONFIG), 5, 3);
    expect(g.level).toBe(5);
    expect(g.slabs).toHaveLength(0);
    expect(g.span).toBe(levelSpan(CONFIG, 5));
    expect(g.cargo).not.toBeNull();
  });
});

describe('score', () => {
  it('awards 10 per slab when still playing', () => {
    const g = settleAt(goalFor(CONFIG, 0));
    expect(g.phase).toBe('playing');
    expect(computeScore(g)).toBe(10);
  });

  it('adds bonus on win, larger on higher levels', () => {
    let g = createGame(CONFIG);
    for (let i = 0; i < CONFIG.slabsToWin; i += 1) {
      g = startHold(CONFIG, g);
      const side = g.activeSide!;
      const sameSide = g.slabs.filter((s) => s.side === side).length;
      g = releaseHold(CONFIG, { ...g, activeY: goalFor(CONFIG, sameSide) });
    }
    expect(g.phase).toBe('won');
    const base = computeScore(g);
    expect(base).toBe(CONFIG.slabsToWin * 10 + CONFIG.slabsToWin * 5);
    const higher = computeScore({ ...g, level: 3 });
    expect(higher).toBe(base + 40);
  });

  it('loses gives no win bonus', () => {
    const g = settleAt(CONFIG.maxY - 50);
    expect(g.phase).toBe('lost');
    expect(computeScore(g)).toBe(10);
  });
});
