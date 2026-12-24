export interface Vec {
  x: number;
  y: number;
}

export type Side = 'left' | 'right';

export interface Slab {
  side: Side;
  y: number;
}

export interface GameConfig {
  width: number;
  height: number;
  groundY: number;
  slabWidth: number;
  slabThickness: number;
  pillarX: number;
  span: number;
  springCount: number;
  minY: number;
  maxY: number;
  dropSpeed: number;
  initialCurve: number;
  maxSlope: number;
  slabsToWin: number;
  wavePeriod: number;
}

export const CONFIG: GameConfig = {
  width: 360,
  height: 640,
  groundY: 600,
  slabWidth: 44,
  slabThickness: 14,
  pillarX: 50,
  span: 260,
  springCount: 12,
  minY: 360,
  maxY: 470,
  dropSpeed: 240,
  initialCurve: 70,
  maxSlope: 0.85,
  slabsToWin: 12,
  wavePeriod: 2.8,
};

export type Phase = 'menu' | 'playing' | 'lost' | 'won';

export interface GameState {
  phase: Phase;
  time: number;
  waveY: number;
  slabs: Slab[];
  activeSide: Side | null;
  activeY: number;
  goal: number;
  collapse: number;
}

export function waveLevel(time: number, period: number): number {
  const t = (time % period) / period;
  return t * t * (3 - 2 * t);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function goalFor(config: GameConfig, index: number): number {
  const step = (config.maxY - config.minY) / config.slabsToWin;
  return clamp(config.maxY - step * (index + 1), config.minY, config.maxY);
}

export function createState(config: GameConfig, phase: Phase): GameState {
  const state: GameState = {
    phase,
    time: 0,
    waveY: 0,
    slabs: [],
    activeSide: null,
    activeY: config.maxY,
    goal: 0,
    collapse: 0,
  };
  state.goal = goalFor(config, 0);
  state.waveY = waveLevel(0, config.wavePeriod);
  return state;
}

export function createGame(config: GameConfig): GameState {
  return createState(config, 'playing');
}

export function countSlabs(state: GameState, side: Side): number {
  return state.slabs.filter((slab) => slab.side === side).length;
}

export function slabX(config: GameConfig, side: Side, index: number): number {
  const base = side === 'left' ? config.pillarX : config.pillarX + config.span;
  const offset = config.slabWidth * (0.5 + index);
  return side === 'left' ? base - offset : base + offset;
}

export function curvePoints(config: GameConfig, state: GameState): Vec[] {
  const left = state.slabs.filter((s) => s.side === 'left');
  const right = state.slabs.filter((s) => s.side === 'right');
  const points: Vec[] = [];
  const leftSlabs = [...left].reverse();
  leftSlabs.forEach((slab, i) => {
    points.push({ x: slabX(config, 'left', i), y: slab.y });
  });
  points.push({ x: config.pillarX, y: config.maxY });
  points.push({ x: config.pillarX + config.span, y: config.maxY });
  right.forEach((slab, i) => {
    points.push({ x: slabX(config, 'right', i), y: slab.y });
  });
  return points;
}

export function maxSlope(config: GameConfig, state: GameState): number {
  const pts = curvePoints(config, state);
  let max = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const dx = Math.abs(b.x - a.x);
    if (dx < 1e-6) continue;
    max = Math.max(max, Math.abs(b.y - a.y) / dx);
  }
  return max;
}

export function startHold(config: GameConfig, state: GameState): GameState {
  if (state.phase !== 'playing' || state.activeSide !== null) return state;
  const left = countSlabs(state, 'left');
  const right = countSlabs(state, 'right');
  const side: Side = left <= right ? 'left' : 'right';
  return {
    ...state,
    activeSide: side,
    activeY: config.minY,
    goal: goalFor(config, Math.max(left, right)),
  };
}

export function releaseHold(config: GameConfig, state: GameState): GameState {
  if (state.phase !== 'playing' || state.activeSide === null) return state;
  const slab: Slab = { side: state.activeSide, y: state.activeY };
  const slabs = [...state.slabs, slab];
  const next: GameState = { ...state, slabs, activeSide: null };
  const slope = maxSlope(config, next);
  if (slope > config.maxSlope) {
    next.phase = 'lost';
    next.collapse = slope;
  } else if (slabs.length >= config.slabsToWin) {
    next.phase = 'won';
  }
  return next;
}

export function tick(config: GameConfig, state: GameState, dt: number): GameState {
  if (state.phase !== 'playing') return state;
  const time = state.time + dt;
  const waveY = waveLevel(time, config.wavePeriod);
  const y = state.activeSide === null ? state.activeY : Math.min(config.maxY, state.activeY + config.dropSpeed * dt);
  return { ...state, time, waveY, activeY: y };
}

export function computeScore(state: GameState): number {
  return state.slabs.length * 10;
}
