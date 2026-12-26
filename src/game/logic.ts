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
  sway: number;
  cargo: Cargo | null;
}
export interface Cargo {
  side: Side;
  offset: number;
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
    sway: 0,
    cargo: null,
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


export const SPRING_K = 60;
export const SPRING_DAMP = 6;
export const CARGO_MASS = 1.5;

export function springAccel(sway: number, velocity: number, force: number): number {
  return -SPRING_K * sway - SPRING_DAMP * velocity + force;
}

export function stepSway(
  state: GameState,
  velocity: number,
  dt: number,
  wind: number,
  cargo: Cargo | null = state.cargo,
): { sway: number; velocity: number } {
  const bias = cargo ? (cargo.side === 'left' ? -1 : 1) : 0;
  const force = wind + bias * CARGO_MASS * 8 + state.slabs.length * 0.4;
  const a = (s: number, v: number) => springAccel(s, v, force);
  const k1s = velocity;
  const k1v = a(state.sway, velocity);
  const k2s = velocity + k1v * dt * 0.5;
  const k2v = a(state.sway + k1s * dt * 0.5, velocity + k1v * dt * 0.5);
  const k3s = velocity + k2v * dt * 0.5;
  const k3v = a(state.sway + k2s * dt * 0.5, velocity + k2v * dt * 0.5);
  const k4s = velocity + k3v * dt;
  const k4v = a(state.sway + k3s * dt, velocity + k3v * dt);
  const sway = state.sway + ((k1s + 2 * k2s + 2 * k3s + k4s) * dt) / 6;
  const nextVelocity = velocity + ((k1v + 2 * k2v + 2 * k3v + k4v) * dt) / 6;
  return { sway, velocity: nextVelocity };
}

export function archTilt(state: GameState, time: number, amplitude = 0.05): number {
  const freq = 2.4;
  const load = clamp(state.sway, -1.5, 1.5) * 0.09;
  const env = 1 - clamp(state.slabs.length / 40, 0, 0.35);
  const swing = Math.sin(time * freq) * amplitude * env;
  return clamp(swing + load, -0.35, 0.35);
}

export interface StartLevel {
  slabs: Slab[];
  cargo: Cargo;
}

export function startLevel(config: GameConfig): StartLevel {
  const y = config.maxY - 8;
  return {
    slabs: [
      { side: 'left', y: goalFor(config, 1) },
      { side: 'left', y },
      { side: 'right', y },
      { side: 'right', y: goalFor(config, 1) },
    ],
    cargo: { side: 'left', offset: 0.5 },
  };
}

export function applyStartLevel(config: GameConfig, state: GameState): GameState {
  const level = startLevel(config);
  const next: GameState = { ...state, slabs: level.slabs, cargo: level.cargo };
  next.goal = goalFor(config, Math.max(countSlabs(next, 'left'), countSlabs(next, 'right')));
  return next;
}
