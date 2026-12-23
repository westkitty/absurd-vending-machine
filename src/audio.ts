export interface AudioEventLog {
  t: number; // ms since app boot
  event: string;
  detail?: string;
}

declare global {
  interface Window {
    __ODDMAT_AUDIO_LOG__?: AudioEventLog[];
  }
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bootTime = performance.now();

  constructor() {
    window.__ODDMAT_AUDIO_LOG__ = [];
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof AudioContext !== "undefined") {
      try {
        this.ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(m: boolean) {
    this.muted = m;
  }

  public isMuted() {
    return this.muted;
  }

  private log(event: string, detail?: string) {
    window.__ODDMAT_AUDIO_LOG__?.push({
      t: Math.round(performance.now() - this.bootTime),
      event,
      detail
    });
  }

  private tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.15, delay = 0, freqEnd?: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private noise(dur: number, vol = 0.18, filterFreq = 400, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufSize = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.45));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterFreq, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public coin() {
    this.log("coin");
    this.tone(1850, 0.09, "triangle", 0.16, 0);
    this.tone(2480, 0.16, "sine", 0.15, 0.055);
    this.tone(3320, 0.12, "sine", 0.08, 0.09);
  }

  public coinReturn() {
    this.log("coinReturn");
    this.tone(1420, 0.07, "triangle", 0.14, 0);
    this.tone(1980, 0.09, "triangle", 0.14, 0.07);
    this.tone(1680, 0.11, "sine", 0.12, 0.14);
  }

  public keypad(key: string) {
    this.log("keypad", key);
    this.noise(0.03, 0.15, 1800);
    const base = 520 + (key.charCodeAt(0) % 7) * 65;
    this.tone(base, 0.065, "square", 0.08, 0.005);
  }

  public motor() {
    this.log("motor");
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.linearRampToValueAtTime(118, now + 0.3);
    osc.frequency.linearRampToValueAtTime(104, now + 1.55);
    osc.frequency.linearRampToValueAtTime(68, now + 1.85);
    lfo.frequency.setValueAtTime(18, now);
    lfoGain.gain.setValueAtTime(10, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(340, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.12);
    gain.gain.setValueAtTime(0.11, now + 1.55);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.88);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 1.9);
    lfo.stop(now + 1.9);
  }

  public nudge() {
    this.log("nudge");
    this.noise(0.14, 0.28, 360);
    this.tone(110, 0.12, "triangle", 0.2, 0, 52);
  }

  public hipCheck() {
    this.log("hipCheck");
    this.noise(0.24, 0.4, 480);
    this.tone(95, 0.18, "sawtooth", 0.22, 0, 38);
    this.tone(240, 0.11, "triangle", 0.1, 0.04, 140);
  }

  public tiltSlam() {
    this.log("tiltSlam");
    this.noise(0.36, 0.5, 620);
    this.tone(78, 0.28, "sawtooth", 0.26, 0, 30);
    this.noise(0.22, 0.32, 950, 0.12);
  }

  public flapClunk() {
    this.log("flapClunk");
    this.noise(0.11, 0.25, 700);
    this.tone(180, 0.09, "triangle", 0.14, 0, 88);
  }

  public vendSuccess() {
    this.log("vendSuccess");
    this.tone(523.25, 0.1, "triangle", 0.14, 0);
    this.tone(659.25, 0.1, "triangle", 0.14, 0.09);
    this.tone(783.99, 0.22, "triangle", 0.16, 0.18);
  }

  public jamWarning() {
    this.log("jamWarning");
    this.tone(220, 0.16, "sawtooth", 0.1, 0, 175);
    this.tone(165, 0.26, "sawtooth", 0.11, 0.18, 130);
  }

  public tiltAlarm() {
    this.log("tiltAlarm");
    for (let i = 0; i < 6; i++) {
      const start = i * 0.52;
      this.tone(880, 0.16, "square", 0.12, start, 640);
      this.tone(640, 0.18, "square", 0.12, start + 0.18, 440);
    }
  }

  public prizeReaction(code: string) {
    this.log("prizeReaction", code);
    switch (code) {
      case "A1": // Soap squeak
        this.tone(1100, 0.12, "sine", 0.14, 0, 1900);
        this.tone(1900, 0.1, "sine", 0.12, 0.11, 950);
        break;
      case "A2": // Jelly boing
        this.tone(210, 0.28, "sine", 0.18, 0, 620);
        this.tone(540, 0.18, "sine", 0.12, 0.16, 260);
        break;
      case "A3": // Beans rattle
        for (let i = 0; i < 4; i++) this.noise(0.05, 0.16, 2200, i * 0.055);
        break;
      case "A4": // Bowling strike clack
        this.noise(0.14, 0.28, 1800);
        this.tone(420, 0.1, "triangle", 0.16, 0.02, 240);
        break;
      case "B1": // Screaming toaster
        this.tone(680, 0.34, "sawtooth", 0.12, 0, 1080);
        break;
      case "B2": // Spring top hat
        this.tone(180, 0.32, "triangle", 0.16, 0, 740);
        break;
      case "B3": // Pancake splat
        this.noise(0.16, 0.26, 320);
        this.tone(140, 0.12, "sine", 0.14, 0, 65);
        break;
      case "B4": // Ship bell
        this.tone(1320, 0.3, "sine", 0.16, 0);
        this.tone(1320, 0.35, "sine", 0.15, 0.18);
        break;
      case "C1": // Ladder clatter
        this.tone(520, 0.06, "square", 0.09, 0);
        this.tone(440, 0.06, "square", 0.09, 0.07);
        this.tone(360, 0.08, "square", 0.09, 0.14);
        break;
      case "C2": // Boomerang slide whistle
        this.tone(420, 0.18, "sine", 0.15, 0, 1280);
        this.tone(1280, 0.2, "sine", 0.14, 0.18, 420);
        break;
      case "C3": // Accordion wheeze chord
        this.tone(330, 0.35, "sawtooth", 0.08, 0);
        this.tone(415, 0.35, "sawtooth", 0.08, 0);
        this.tone(494, 0.35, "sawtooth", 0.08, 0);
        break;
      case "C4": // Trombone wah-wah-waaaah
        this.tone(311, 0.2, "sawtooth", 0.11, 0, 293);
        this.tone(293, 0.2, "sawtooth", 0.11, 0.22, 277);
        this.tone(277, 0.42, "sawtooth", 0.12, 0.44, 235);
        break;
      default:
        this.tone(660, 0.15, "triangle", 0.14);
    }
  }
}
