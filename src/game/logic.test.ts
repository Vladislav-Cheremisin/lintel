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
  archTilt,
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
