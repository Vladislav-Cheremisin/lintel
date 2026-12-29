import { describe, expect, it } from 'vitest';
import {
  createEffects,
  spawnBubbles,
  spawnRipple,
  spawnCracks,
  spawnCrest,
  stepEffects,
  bubbleAlpha,
  crackAlpha,
  rippleProgress,
} from './effects';
import { tonePattern, isSoundEnabled, setSoundEnabled, resetSoundEngine } from './audio';

describe('effects', () => {
  it('spawns and ages bubbles until they expire', () => {
    let fx = spawnBubbles(createEffects(), 100, 200, 5, 2);
    expect(fx.bubbles).toHaveLength(5);
    const y0 = fx.bubbles[0]!.y;
    fx = stepEffects(fx, 0.1);
    expect(fx.bubbles[0]!.y).toBeLessThan(y0);
    fx = stepEffects(fx, 2);
    expect(fx.bubbles).toHaveLength(0);
  });

  it('ripple expands and fades out', () => {
    let fx = spawnRipple(createEffects(), 50, 60, 1);
    const r0 = fx.ripples[0]!;
    expect(rippleProgress(r0)).toBe(0);
    fx = stepEffects(fx, 0.3);
    expect(fx.ripples[0]!.radius).toBeGreaterThan(r0.radius);
    expect(rippleProgress(fx.ripples[0]!)).toBeGreaterThan(0);
    fx = stepEffects(fx, 2);
    expect(fx.ripples).toHaveLength(0);
  });

  it('spawns more cracks on steep collapse', () => {
    const soft = spawnCracks(createEffects(), 100, 100, 0.9, 1);
    const steep = spawnCracks(createEffects(), 100, 100, 1.5, 1);
    expect(soft.cracks).toHaveLength(3);
    expect(steep.cracks).toHaveLength(5);
    expect(crackAlpha(soft.cracks[0]!)).toBeGreaterThan(0.9);
    const faded = stepEffects(soft, 2);
    expect(faded.cracks).toHaveLength(0);
  });

  it('crest expands over time and bubble alpha fades', () => {
    let fx = spawnCrest(createEffects(), 180, 400, 2.8);
    fx = stepEffects(fx, 0.4);
    expect(fx.crests[0]!.radius).toBeGreaterThan(4);
    const fx2 = spawnBubbles(createEffects(), 0, 0, 1, 1);
    const b = fx2.bubbles[0]!;
    expect(bubbleAlpha(b)).toBe(1);
    expect(bubbleAlpha({ ...b, age: b.life })).toBe(0);
  });
});

describe('audio patterns', () => {
  it('defines tones for every sound without files', () => {
    for (const id of ['place', 'bubble', 'win', 'lose', 'crack', 'wave'] as const) {
      const pattern = tonePattern(id);
      expect(pattern.length).toBeGreaterThan(0);
      for (const tone of pattern) {
        expect(tone.freq).toBeGreaterThan(0);
        expect(tone.dur).toBeGreaterThan(0);
      }
    }
  });

  it('toggles sound preference and persists it', () => {
    localStorage.clear();
    resetSoundEngine();
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    expect(localStorage.getItem('lintel-mute')).toBe('1');
    setSoundEnabled(true);
    expect(isSoundEnabled()).toBe(true);
    expect(localStorage.getItem('lintel-mute')).toBe('0');
  });
});
