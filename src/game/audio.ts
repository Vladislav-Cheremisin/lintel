export type SoundId = 'place' | 'bubble' | 'win' | 'lose' | 'crack' | 'wave';

interface Tone {
  freq: number;
  to?: number;
  type: OscillatorType;
  start: number;
  dur: number;
  gain: number;
}

const TONES: Record<SoundId, Tone[]> = {
  place: [{ freq: 330, to: 210, type: 'triangle', start: 0, dur: 0.12, gain: 0.16 }],
  bubble: [
    { freq: 520, to: 900, type: 'sine', start: 0, dur: 0.1, gain: 0.09 },
    { freq: 700, to: 1200, type: 'sine', start: 0.05, dur: 0.08, gain: 0.06 },
  ],
  crack: [
    { freq: 180, to: 60, type: 'sawtooth', start: 0, dur: 0.22, gain: 0.14 },
    { freq: 90, to: 40, type: 'square', start: 0.04, dur: 0.18, gain: 0.08 },
  ],
  wave: [{ freq: 140, to: 90, type: 'sine', start: 0, dur: 0.6, gain: 0.1 }],
  win: [
    { freq: 523, type: 'triangle', start: 0, dur: 0.18, gain: 0.16 },
    { freq: 659, type: 'triangle', start: 0.12, dur: 0.18, gain: 0.16 },
    { freq: 784, type: 'triangle', start: 0.24, dur: 0.28, gain: 0.18 },
  ],
  lose: [
    { freq: 392, to: 262, type: 'sawtooth', start: 0, dur: 0.25, gain: 0.14 },
    { freq: 262, to: 130, type: 'sawtooth', start: 0.2, dur: 0.4, gain: 0.14 },
  ],
};

export function tonePattern(id: SoundId): Tone[] {
  return TONES[id];
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private enabled = true;

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.8 : 0;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.8 : 0;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        this.master = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensure();
  }

  play(id: SoundId): void {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    for (const tone of TONES[id]) {
      if (tone.freq <= 0 || tone.dur <= 0) continue;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = tone.type;
        const t0 = now + tone.start;
        osc.frequency.setValueAtTime(tone.freq, t0);
        if (tone.to && tone.to > 0) osc.frequency.exponentialRampToValueAtTime(tone.to, t0 + tone.dur);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(tone.gain, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + tone.dur);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t0);
        osc.stop(t0 + tone.dur + 0.02);
      } catch {
        // audio is best-effort
      }
    }
  }

  reset(): void {
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.master = null;
  }
}

function muted(): boolean {
  try {
    return globalThis.localStorage?.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

const MUTE_KEY = 'lintel-mute';

const engine = new AudioEngine();
engine.setEnabled(!muted());

export function playSound(id: SoundId): void {
  engine.play(id);
}

export function unlockAudio(): void {
  engine.unlock();
}

export function setSoundEnabled(on: boolean): void {
  engine.setEnabled(on);
  try {
    globalThis.localStorage?.setItem(MUTE_KEY, on ? '0' : '1');
  } catch {
    // ignore storage errors
  }
}

export function isSoundEnabled(): boolean {
  return engine.isEnabled();
}

export function resetSoundEngine(): void {
  engine.reset();
}
