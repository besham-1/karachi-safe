import type {SirenPreset} from '../types/emergency';

class EmergencySirenEngine {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private sweepTimer: number | null = null;
  private isPlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore unlock errors
    }
  }

  public start(params: {
    volume: number; // 0..100
    preset: SirenPreset;
    vibrate?: boolean;
  }): boolean {
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const normalizedVol = Math.max(0, Math.min(1, params.volume / 100));
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    if (params.preset === 'siren') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(720, ctx.currentTime);
      gain.gain.setValueAtTime(normalizedVol * 0.28, ctx.currentTime);
      let high = true;
      this.sweepTimer = window.setInterval(() => {
        if (!this.ctx || !this.osc) return;
        const target = high ? 1280 : 680;
        this.osc.frequency.exponentialRampToValueAtTime(target, this.ctx.currentTime + 0.42);
        high = !high;
      }, 480);
    } else if (params.preset === 'pulse') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(980, ctx.currentTime);
      gain.gain.setValueAtTime(normalizedVol * 0.22, ctx.currentTime);
      let on = false;
      this.sweepTimer = window.setInterval(() => {
        if (!this.ctx || !this.gain) return;
        this.gain.gain.setValueAtTime(on ? normalizedVol * 0.22 : 0.0001, this.ctx.currentTime);
        on = !on;
      }, 240);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      gain.gain.setValueAtTime(normalizedVol * 0.2, ctx.currentTime);
      let step = 0;
      const notes = [660, 880, 990];
      this.sweepTimer = window.setInterval(() => {
        if (!this.ctx || !this.osc) return;
        this.osc.frequency.setValueAtTime(notes[step % notes.length], this.ctx.currentTime);
        step += 1;
      }, 320);
    }

    osc.start();
    this.osc = osc;
    this.gain = gain;
    this.isPlaying = true;

    if (params.vibrate && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([350, 150, 350, 150, 500]);
      } catch {
        // Ignore vibration block
      }
    }

    return true;
  }

  public setVolume(volume: number, preset: SirenPreset): void {
    if (!this.isPlaying || !this.ctx || !this.gain) return;
    const normalizedVol = Math.max(0, Math.min(1, volume / 100));
    const scale = preset === 'siren' ? 0.28 : preset === 'pulse' ? 0.22 : 0.2;
    this.gain.gain.setValueAtTime(normalizedVol * scale, this.ctx.currentTime);
  }

  public playShortBeep(volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    const level = Math.max(0, Math.min(1, volume / 100)) * 0.16;
    gain.gain.setValueAtTime(level, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  }

  public stop(): void {
    if (this.sweepTimer !== null) {
      window.clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    if (this.osc) {
      try {
        this.osc.stop();
        this.osc.disconnect();
      } catch {
        // Already stopped
      }
      this.osc = null;
    }
    if (this.gain) {
      try {
        this.gain.disconnect();
      } catch {
        // Ignore
      }
      this.gain = null;
    }
    this.isPlaying = false;
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  }
}

export const sirenEngine = new EmergencySirenEngine();
