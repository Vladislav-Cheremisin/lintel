import { create } from 'zustand';
import {
  CONFIG,
  type GameState,
  type Phase,
  createState,
  tick,
  startHold,
  releaseHold,
  computeScore,
  stepSway,
  generateRunLevel,
} from './logic';

const BEST_KEY = 'lintel-best';

function readBest(): number {
  try {
    const raw = globalThis.localStorage?.getItem(BEST_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function writeBest(score: number): void {
  try {
    globalThis.localStorage?.setItem(BEST_KEY, String(score));
  } catch {
    // ignore storage errors
  }
}

export interface GameStore {
  game: GameState;
  best: number;
  level: number;
  startLevel: (level?: number) => void;
  nextLevel: () => void;
  swayVelocity: number;
  start: () => void;
  reset: () => void;
  press: () => void;
  release: () => void;
  step: (dt: number) => void;
}

function fresh(phase: Phase, level = 1): GameState {
  const base = createState(CONFIG, phase);
  if (phase === 'menu') return base;
  return generateRunLevel(CONFIG, base, level, level);
}

export const useGameStore = create<GameStore>((set, get) => ({
  game: fresh('menu'),
  best: readBest(),
  level: 1,
  swayVelocity: 0,
  start: () => {
    const { level } = get();
    const game = fresh('playing', level);
    set({ game, swayVelocity: 0 });
  },
  startLevel: (level = 1) => {
    const game = fresh('playing', level);
    set({ game, level, swayVelocity: 0 });
  },
  nextLevel: () => {
    const { level } = get();
    const nextLevel = level + 1;
    const game = fresh('playing', nextLevel);
    set({ game, level: nextLevel, swayVelocity: 0 });
  },
  reset: () => set({ game: fresh('menu'), level: 1, swayVelocity: 0 }),
  press: () => {
    const { game } = get();
    set({ game: startHold(CONFIG, game) });
  },
  release: () => {
    const { game, best } = get();
    const next = releaseHold(CONFIG, game);
    if (next.phase === 'won' || next.phase === 'lost') {
      const score = computeScore(next);
      if (score > best) {
        writeBest(score);
        set({ best: score });
      }
    }
    set({ game: next });
  },
  step: (dt) => {
    const { game } = get();
    if (game.phase !== 'playing') return;
    const { swayVelocity } = get();
    const moved = tick(CONFIG, game, dt);
    const sway = stepSway(moved, swayVelocity, dt, 0);
    set({ game: { ...moved, sway: sway.sway }, swayVelocity: sway.velocity });
  },
}));
