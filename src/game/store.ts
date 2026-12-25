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
  swayVelocity: number;
  start: () => void;
  reset: () => void;
  press: () => void;
  release: () => void;
  step: (dt: number) => void;
}

function fresh(phase: Phase): GameState {
  return createState(CONFIG, phase);
}

export const useGameStore = create<GameStore>((set, get) => ({
  game: fresh('menu'),
  best: readBest(),
  swayVelocity: 0,
  start: () => {
    const game = fresh('playing');
    set({ game, swayVelocity: 0 });
  },
  reset: () => set({ game: fresh('menu') }),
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
