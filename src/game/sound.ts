class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak: number = 0.14,
    delay: number = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playPaddleHit() {
    this.playTone(280, 420, 0.08, 'triangle', 0.15);
  }

  public playWallHit() {
    this.playTone(190, 150, 0.05, 'sine', 0.08);
  }

  public playBrickHit(isArmoredClang: boolean = false) {
    if (isArmoredClang) {
      this.playTone(720, 480, 0.09, 'square', 0.09);
    } else {
      this.playTone(520, 780, 0.09, 'triangle', 0.13);
    }
  }

  public playExplosion() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const duration = 0.28;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    this.playTone(130, 48, 0.24, 'sawtooth', 0.14);
  }

  public playPowerUp() {
    this.playTone(440, 660, 0.09, 'sine', 0.13, 0);
    this.playTone(660, 880, 0.12, 'sine', 0.13, 0.07);
  }

  public playHazardHit() {
    this.playTone(210, 95, 0.18, 'sawtooth', 0.16, 0);
    this.playTone(150, 75, 0.2, 'square', 0.1, 0.05);
  }

  public playLifeLost() {
    this.playTone(320, 110, 0.28, 'sawtooth', 0.12);
  }

  public playLevelClear() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.13, 'triangle', 0.14, idx * 0.08);
    });
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      const dur = idx === notes.length - 1 ? 0.35 : 0.12;
      this.playTone(n, n, dur, 'triangle', 0.15, idx * 0.09);
    });
  }

  public playGameOver() {
    const notes = [349.23, 311.13, 277.18, 220];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 0.92, 0.18, 'sawtooth', 0.11, idx * 0.13);
    });
  }
}

export const soundEngine = new SoundEngine();
