export interface Bubble {
  x: number;
  y: number;
  r: number;
  age: number;
  life: number;
  rise: number;
  drift: number;
}

export interface Ripple {
  x: number;
  y: number;
  radius: number;
  age: number;
  life: number;
  strength: number;
}

export interface Crack {
  x: number;
  y: number;
  angle: number;
  length: number;
  age: number;
  life: number;
}

export interface WaveCrest {
  x: number;
  y: number;
  radius: number;
  age: number;
  life: number;
}

export interface Effects {
  bubbles: Bubble[];
  ripples: Ripple[];
  cracks: Crack[];
  crests: WaveCrest[];
}

export function createEffects(): Effects {
  return { bubbles: [], ripples: [], cracks: [], crests: [] };
}

export function spawnBubbles(
  fx: Effects,
  x: number,
  y: number,
  count: number,
  seed = 1,
): Effects {
  const bubbles: Bubble[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = (seed * (i + 1) * 2654435761) >>> 0;
    const rnd = (t % 1000) / 1000;
    const rnd2 = ((t >> 10) % 1000) / 1000;
    bubbles.push({
      x: x + (rnd - 0.5) * 26,
      y: y - rnd2 * 10,
      r: 2 + rnd * 5,
      age: 0,
      life: 0.6 + rnd2 * 0.7,
      rise: 26 + rnd * 34,
      drift: (rnd - 0.5) * 24,
    });
  }
  return { ...fx, bubbles: [...fx.bubbles, ...bubbles] };
}

export function spawnRipple(
  fx: Effects,
  x: number,
  y: number,
  strength = 1,
): Effects {
  return {
    ...fx,
    ripples: [...fx.ripples, { x, y, radius: 6, age: 0, life: 0.75, strength }],
  };
}

export function spawnCracks(
  fx: Effects,
  x: number,
  y: number,
  slope: number,
  seed = 1,
): Effects {
  const count = slope > 1.15 ? 5 : 3;
  const cracks: Crack[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = (seed * (i + 3) * 40503) >>> 0;
    const rnd = (t % 1000) / 1000;
    cracks.push({
      x: x + (rnd - 0.5) * 40,
      y: y + (rnd - 0.5) * 10,
      angle: -Math.PI * 0.5 + (rnd - 0.5) * 1.6,
      length: 18 + rnd * 26,
      age: 0,
      life: 1.4,
    });
  }
  return { ...fx, cracks: [...fx.cracks, ...cracks] };
}

export function spawnCrest(
  fx: Effects,
  x: number,
  y: number,
  period: number,
): Effects {
  return {
    ...fx,
    crests: [...fx.crests, { x, y, radius: 4, age: 0, life: Math.min(1.6, period * 0.5) }],
  };
}

export function stepEffects(fx: Effects, dt: number): Effects {
  const bubbles = fx.bubbles
    .map((b) => ({
      ...b,
      age: b.age + dt,
      y: b.y - b.rise * dt,
      x: b.x + b.drift * dt,
      r: b.r + dt * 1.2,
    }))
    .filter((b) => b.age < b.life);
  const ripples = fx.ripples
    .map((r) => ({ ...r, age: r.age + dt, radius: r.radius + (60 + r.strength * 50) * dt }))
    .filter((r) => r.age < r.life);
  const cracks = fx.cracks
    .map((c) => ({ ...c, age: c.age + dt }))
    .filter((c) => c.age < c.life);
  const crests = fx.crests
    .map((c) => ({ ...c, age: c.age + dt, radius: c.radius + 90 * dt }))
    .filter((c) => c.age < c.life);
  return { bubbles, ripples, cracks, crests };
}

export function bubbleAlpha(b: Bubble): number {
  const t = b.age / b.life;
  return Math.max(0, Math.min(1, 1 - t * t));
}

export function rippleProgress(r: Ripple | WaveCrest): number {
  return Math.max(0, Math.min(1, r.age / r.life));
}

export function crackAlpha(c: Crack): number {
  const t = c.age / c.life;
  return Math.max(0, Math.min(1, (1 - t) * 1.2));
}
