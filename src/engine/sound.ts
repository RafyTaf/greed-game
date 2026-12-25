import type { RarityTier } from '../data/types';

const MUTE_KEY = 'greed_muted_v1';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    try {
      localStorage.setItem(MUTE_KEY, val ? '1' : '0');
    } catch {
      // ignore
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.playTypoPrompt();
    return this.muted;
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, startOffset: number, duration: number, type: OscillatorType, gainPeak: number, endFreq?: number): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playStart(): void {
    this.tone(220, 0, 0.12, 'triangle', 0.14);
    this.tone(330, 0.08, 0.12, 'triangle', 0.16);
    this.tone(440, 0.16, 0.22, 'sine', 0.18);
  }

  public playAccept(tier: RarityTier, streak: number): void {
    // Pitch climbs with streak, harmonics climb with tier!
    const semitoneShift = Math.min(streak - 1, 14);
    const root = 330 * Math.pow(2, semitoneShift / 12);

    if (tier === 1) {
      this.tone(root, 0, 0.11, 'sine', 0.14);
      this.tone(root * 1.25, 0.05, 0.12, 'triangle', 0.1);
    } else if (tier === 2) {
      this.tone(root, 0, 0.11, 'triangle', 0.15);
      this.tone(root * 1.25, 0.045, 0.14, 'sine', 0.14);
      this.tone(root * 1.5, 0.09, 0.16, 'sine', 0.12);
    } else if (tier === 3) {
      this.tone(root, 0, 0.12, 'triangle', 0.16);
      this.tone(root * 1.25, 0.04, 0.14, 'triangle', 0.15);
      this.tone(root * 1.5, 0.08, 0.18, 'sine', 0.16);
      this.tone(root * 2, 0.12, 0.22, 'sine', 0.13);
    } else if (tier === 4) {
      // Deep Cut: rich synth arpeggio
      const notes = [1, 1.25, 1.5, 1.875, 2];
      notes.forEach((mult, i) => {
        this.tone(root * mult, i * 0.038, 0.22, i % 2 === 0 ? 'triangle' : 'sine', 0.15);
      });
    } else {
      // Legendary: golden shimmer chord!
      const notes = [1, 1.25, 1.5, 2, 2.5, 3];
      notes.forEach((mult, i) => {
        this.tone(root * mult, i * 0.035, 0.34, 'sine', 0.16);
      });
    }
  }

  public playTypoPrompt(): void {
    this.tone(520, 0, 0.06, 'sine', 0.09);
    this.tone(620, 0.06, 0.08, 'sine', 0.09);
  }

  public playDuplicate(): void {
    this.tone(240, 0, 0.07, 'triangle', 0.11, 190);
    this.tone(190, 0.075, 0.09, 'triangle', 0.1, 160);
  }

  public playTick(urgent: boolean): void {
    this.tone(urgent ? 980 : 680, 0, 0.045, 'sine', urgent ? 0.1 : 0.05);
  }

  public playCashOut(): void {
    // Vault lock + triumphant register chime
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.tone(freq, i * 0.055, 0.28, 'triangle', 0.16);
    });
    this.tone(1567.98, 0.22, 0.38, 'sine', 0.14);
  }

  public playBust(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    // Dramatic descending sub-bass drop
    this.tone(195, 0, 0.42, 'sawtooth', 0.22, 42);
    this.tone(145, 0.04, 0.48, 'square', 0.16, 34);
    // Brief shatter noise burst
    const bufferSize = Math.floor(ctx.sampleRate * 0.22);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }
}

export const sound = new SoundEngine();
