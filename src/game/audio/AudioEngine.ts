import type { SoundPackId } from '../palette';

const PENTATONIC_HZ = [
  523.25, 587.33, 659.25, 783.99, 880.0, 1046.5,
  1174.66, 1318.51, 1567.98, 1760.0, 2093.0, 2349.32,
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private soundEnabled = true;
  private musicEnabled = false;
  private pack: SoundPackId = 'marimba';
  private activeVoices = 0;
  private lastSlideAt = 0;
  private musicTimer: number | null = null;
  private musicStep = 0;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          this.stopMusicLoop();
        } else if (document.visibilityState === 'visible') {
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => undefined);
          }
          if (this.musicEnabled && this.ctx) {
            this.startMusicLoop();
          }
        }
      });
    }
  }

  public setSettings(opts: { sound: boolean; music: boolean; pack: SoundPackId }): void {
    this.soundEnabled = opts.sound;
    this.musicEnabled = opts.music;
    this.pack = opts.pack;

    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(opts.sound ? 0.85 : 0, this.ctx.currentTime, 0.02);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(opts.music ? 0.14 : 0, this.ctx.currentTime, 0.05);
    }
    if (opts.music && this.ctx) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // iPadOS < 17 fallback
    }

    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.8;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.soundEnabled ? 0.85 : 0;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.14 : 0;

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      this.noiseBuf = this.buildNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    if (this.musicEnabled) {
      this.startMusicLoop();
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private canSpawnVoice(): boolean {
    return Boolean(this.ctx && this.sfxGain && this.soundEnabled && this.activeVoices < 24);
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
    endFreq?: number,
    dest?: GainNode
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.activeVoices >= 24) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(dest ?? this.sfxGain);

    this.activeVoices++;
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      osc.disconnect();
      g.disconnect();
    };
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  }

  private noise(dur: number, filterFreq: number, q: number, vol: number, delay = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuf || this.activeVoices >= 24) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(filterFreq, t0);
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);

    this.activeVoices++;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      src.disconnect();
      filt.disconnect();
      g.disconnect();
    };
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  }

  public playUiClick(): void {
    if (!this.canSpawnVoice()) return;
    this.tone(700, 0.03, 'sine', 0.14);
  }

  public playPickup(): void {
    if (!this.canSpawnVoice()) return;
    this.tone(520, 0.045, 'triangle', 0.18, 0, 620);
  }

  public playSlide(): void {
    if (!this.canSpawnVoice()) return;
    const now = performance.now();
    if (now - this.lastSlideAt < 82) return; // <= 12 Hz
    this.lastSlideAt = now;
    this.noise(0.045, 550, 2.2, 0.08);
  }

  public playBump(): void {
    if (!this.canSpawnVoice()) return;
    this.tone(110, 0.065, 'sine', 0.22, 0, 65);
    this.noise(0.03, 300, 1.5, 0.07);
  }

  public playUndo(): void {
    if (!this.canSpawnVoice()) return;
    this.tone(440, 0.09, 'triangle', 0.15, 0, 290);
    this.noise(0.08, 700, 1.2, 0.06);
  }

  public playExit(comboStep: number): void {
    if (!this.canSpawnVoice()) return;
    const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, comboStep - 1));
    const hz = PENTATONIC_HZ[idx];
    const oscType: OscillatorType =
      this.pack === 'chiptune' ? 'square' : this.pack === 'wood' ? 'triangle' : 'sine';
    const vol = this.pack === 'chiptune' ? 0.14 : 0.24;

    this.tone(hz, 0.19, oscType, vol);
    this.tone(hz * 2, 0.1, this.pack === 'bell' ? 'sine' : 'triangle', vol * 0.45);
    this.noise(0.11, 1100, 1.5, 0.07);
  }

  public playHammer(): void {
    if (!this.canSpawnVoice()) return;
    this.tone(150, 0.14, 'triangle', 0.3, 0, 52);
    this.noise(0.14, 1800, 1.0, 0.18, 0.01);
  }

  public playVacuum(): void {
    if (!this.canSpawnVoice()) return;
    this.tone(680, 0.3, 'sawtooth', 0.12, 0, 140);
    this.noise(0.28, 900, 2.5, 0.14);
  }

  public playRocket(): void {
    if (!this.canSpawnVoice()) return;
    this.tone(320, 0.16, 'sine', 0.16, 0, 1200);
    this.noise(0.15, 1600, 1.2, 0.16, 0.12);
  }

  public playMasterKey(): void {
    if (!this.canSpawnVoice()) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.22, 'sine', 0.16, i * 0.05);
    });
  }

  public playVictory(isBoss: boolean): void {
    if (!this.canSpawnVoice()) return;
    // Chime
    this.tone(880, 0.45, 'sine', 0.22, 0.05);
    this.tone(1318.5, 0.45, 'sine', 0.16, 0.11);

    // Ascending fanfare C5 E5 G5 C6 E6
    const notes = isBoss
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
      : [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((hz, i) => {
      const t = 0.28 + i * 0.09;
      this.tone(hz, 0.26, 'triangle', 0.2, t);
      this.tone(hz * 0.5, 0.26, 'sine', 0.12, t);
    });

    // Final sustained triad
    const endT = 0.28 + notes.length * 0.09 + 0.03;
    [523.25, 659.25, 783.99, 1046.5].forEach((hz) => {
      this.tone(hz, 0.72, 'sine', 0.14, endT);
    });
  }

  public playStar(starNum: number): void {
    if (!this.canSpawnVoice()) return;
    const base = 783.99 * Math.pow(2, (starNum * 2) / 12);
    this.tone(base, 0.22, 'triangle', 0.2);
    this.tone(base * 2, 0.14, 'sine', 0.1);
  }

  public playCoinTick(step = 0): void {
    if (!this.canSpawnVoice()) return;
    const freq = Math.min(2400, 1400 + step * 55);
    this.tone(freq, 0.035, 'square', 0.07);
  }

  public playChestOpen(isGrand: boolean): void {
    if (!this.canSpawnVoice()) return;
    this.tone(130, 0.24, 'sawtooth', 0.12, 0, 230);
    this.noise(0.14, 900, 1.4, 0.12, 0.18);
    const notes = isGrand ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [659.25, 880, 1174.6];
    notes.forEach((hz, i) => {
      this.tone(hz, 0.35, 'sine', 0.18, 0.22 + i * 0.07);
    });
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null || !this.ctx || !this.musicGain) return;
    const beatMs = Math.round((60 / 84) * 1000);
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || !this.musicEnabled || this.ctx.state !== 'running') return;
      const idx = (this.musicStep * 3 + (this.musicStep % 2)) % scale.length;
      const hz = scale[idx];
      this.tone(hz, 0.65, 'sine', 0.28, 0, undefined, this.musicGain);
      if (this.musicStep % 4 === 0) {
        this.tone(hz * 0.5, 1.3, 'triangle', 0.22, 0, undefined, this.musicGain);
      }
      this.musicStep++;
    }, beatMs);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
