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
  generateStormLevel,
  maxSlope,
} from './logic';
import {
  createEffects,
  spawnBubbles,
  spawnRipple,
  spawnCracks,
  spawnCrest,
  stepEffects,
  type Effects,
} from './effects';
import { playSound, setSoundEnabled, isSoundEnabled, unlockAudio } from './audio';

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
  score: number;
  newRecord: boolean;
  effects: Effects;
  soundOn: boolean;
  stormMode: boolean;
  toggleSound: () => void;
  startStorm: () => void;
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
  score: 0,
  newRecord: false,
  effects: createEffects(),
  soundOn: isSoundEnabled(),
  stormMode: false,
  swayVelocity: 0,
  toggleSound: () => {
    const next = !get().soundOn;
    setSoundEnabled(next);
    set({ soundOn: next });
  },
  start: () => {
    const { level, stormMode } = get();
    const base = createState(CONFIG, 'playing');
    const game = stormMode ? generateStormLevel(CONFIG, base, level) : fresh('playing', level);
    unlockAudio();
    set({ game, swayVelocity: 0, score: 0, newRecord: false, effects: createEffects() });
  },
  startStorm: () => {
    const base = createState(CONFIG, 'playing');
    const game = generateStormLevel(CONFIG, base, 1);
    unlockAudio();
    set({
      game,
      stormMode: true,
      level: 1,
      swayVelocity: 0,
      score: 0,
      newRecord: false,
      effects: createEffects(),
    });
  },
  startLevel: (level = 1) => {
    const game = fresh('playing', level);
    unlockAudio();
    set({
      game,
      level,
      swayVelocity: 0,
      score: 0,
      newRecord: false,
      effects: createEffects(),
    });
  },
  nextLevel: () => {
    const { level, stormMode } = get();
    const nextLevel = level + 1;
    const base = createState(CONFIG, 'playing');
    const game = stormMode ? generateStormLevel(CONFIG, base, nextLevel) : fresh('playing', nextLevel);
    set({
      game,
      level: nextLevel,
      swayVelocity: 0,
      score: 0,
      newRecord: false,
      effects: createEffects(),
    });
  },
  reset: () =>
    set({
      game: fresh('menu'),
      stormMode: false,
      level: 1,
      swayVelocity: 0,
      score: 0,
      newRecord: false,
      effects: createEffects(),
    }),
  press: () => {
    const { game, effects } = get();
    const next = startHold(CONFIG, game);
    if (next === game) return;
    const x = CONFIG.pillarX + game.span / 2;
    set({ game: next, effects: spawnRipple(effects, x, next.goal, 0.6) });
    playSound('wave');
  },
  release: () => {
    const { game, best, effects } = get();
    const next = releaseHold(CONFIG, game);
    if (next === game) return;
    const count = next.slabs.length;
    const lastSlab = next.slabs[count - 1]!;
    const x = CONFIG.pillarX + game.span / 2;
    let fx = spawnBubbles(effects, x, lastSlab.y, 4, count);
    let sound: Parameters<typeof playSound>[0] = 'place';
    if (next.phase === 'lost') {
      const slope = maxSlope(CONFIG, next);
      fx = spawnCracks(fx, x, CONFIG.maxY - 40, slope, count);
      sound = 'crack';
    } else if (next.phase === 'won') {
      fx = spawnCrest(fx, x, next.goal, CONFIG.wavePeriod);
      sound = 'win';
    } else {
      sound = 'bubble';
    }
    playSound(sound);
    const score = computeScore(next);
    if (next.phase === 'won' || next.phase === 'lost') {
      const newRecord = score > best;
      if (newRecord) writeBest(score);
      set({
        game: next,
        effects: fx,
        score,
        newRecord,
        ...(newRecord ? { best: score } : {}),
      });
      return;
    }
    set({ game: next, effects: fx, score });
  },
  step: (dt) => {
    const { game, effects } = get();
    if (game.phase !== 'playing') return;
    const { swayVelocity } = get();
    const moved = tick(CONFIG, game, dt);
    const sway = stepSway(moved, swayVelocity, dt, moved.wind);
    let fx = stepEffects(effects, dt);
    const crossedWave = game.waveY > 0.85 && moved.waveY <= game.waveY;
    if (crossedWave) {
      fx = spawnCrest(fx, CONFIG.pillarX + game.span / 2, 300 + moved.waveY * 320, CONFIG.wavePeriod);
    }
    set({
      game: { ...moved, sway: sway.sway },
      effects: fx,
      swayVelocity: sway.velocity,
    });
  },
}));
