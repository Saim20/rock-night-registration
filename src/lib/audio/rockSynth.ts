// Built-in Web Audio API Electric Rock Synth & Interactive Guitar Amp Engine.
// Uses OfflineAudioContext to pre-render seamless looped AudioBuffers played via
// native AudioBufferSourceNode (loop = true) on the audio hardware thread so playback
// NEVER slows down or stutters when the browser tab goes out of focus.

type PresetPattern = {
  bpm: number;
  bassNotes: number[]; // MIDI notes (16 steps = 2 bars of 8th notes)
  leadNotes: (number | null)[]; // MIDI notes (16 steps)
  chordRoots: (number | null)[]; // MIDI roots for power chords (16 steps)
  drive: number;
};

const MIDI_TO_HZ = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const PRESETS: Record<string, PresetPattern> = {
  midnight_shred: {
    bpm: 134,
    bassNotes: [42, 42, 42, 42, 38, 38, 38, 38, 45, 45, 45, 45, 40, 40, 42, 44],
    chordRoots: [54, null, 54, null, 50, null, 50, null, 57, null, 57, null, 52, null, 52, 54],
    leadNotes: [66, null, 69, 73, 74, null, 73, 69, 73, null, 76, 73, 71, 69, 68, null],
    drive: 26,
  },
  du_anthem: {
    bpm: 128,
    bassNotes: [40, 40, 40, 40, 36, 36, 36, 36, 43, 43, 43, 43, 38, 38, 38, 39],
    chordRoots: [52, null, 52, 52, 48, null, 48, null, 55, null, 55, 55, 50, null, 50, null],
    leadNotes: [64, 67, 71, null, 72, null, 71, 67, 71, 67, 64, null, 66, 69, 71, null],
    drive: 22,
  },
  monsoon_riff: {
    bpm: 112,
    bassNotes: [45, 45, 45, 43, 41, 41, 41, 41, 48, 48, 48, 45, 43, 43, 43, 43],
    chordRoots: [57, null, null, 57, 53, null, null, 53, 60, null, 60, null, 55, null, 55, null],
    leadNotes: [69, null, 72, 71, 69, null, 65, null, 72, null, 76, 74, 71, null, 67, null],
    drive: 32,
  },
  neon_mosh: {
    bpm: 142,
    bassNotes: [38, 38, 38, 38, 46, 46, 46, 46, 48, 48, 48, 48, 45, 45, 45, 45],
    chordRoots: [50, 50, null, 50, 58, 58, null, 58, 60, 60, null, 60, 57, 57, 57, null],
    leadNotes: [62, 65, 69, 65, 70, 69, 65, null, 72, 70, 69, 67, 69, 73, 74, null],
    drive: 34,
  },
  electric_rebellion: {
    bpm: 118,
    bassNotes: [47, 47, 47, 47, 43, 43, 43, 43, 38, 38, 38, 38, 42, 42, 42, 44],
    chordRoots: [59, null, 59, null, 55, null, 55, null, 50, null, 50, null, 54, null, 54, null],
    leadNotes: [71, 74, 78, null, 79, 78, 74, 71, 74, null, 73, 71, 70, null, 73, 78],
    drive: 24,
  },
  crimson_ballad: {
    bpm: 146,
    bassNotes: [40, 40, 40, 43, 40, 40, 45, 43, 36, 36, 36, 38, 38, 38, 42, 43],
    chordRoots: [52, null, 52, 55, 52, null, 57, 55, 48, null, 48, 50, 50, null, 54, 55],
    leadNotes: [76, 74, 71, 74, 76, 79, 76, 74, 72, 71, 67, 71, 74, 76, 78, 79],
    drive: 36,
  },
  curzon_echo: {
    bpm: 108,
    bassNotes: [43, 43, 43, 43, 39, 39, 39, 39, 46, 46, 46, 46, 41, 41, 41, 41],
    chordRoots: [55, null, null, 55, 51, null, null, 51, 58, null, null, 58, 53, null, 53, null],
    leadNotes: [67, null, 70, 74, 75, null, 74, 70, 74, null, 70, 67, 69, null, 72, null],
    drive: 16,
  },
  dhaka_groove: {
    bpm: 122,
    bassNotes: [36, 36, 39, 36, 44, 44, 44, 43, 39, 39, 43, 39, 43, 43, 46, 47],
    chordRoots: [48, null, 48, null, 56, null, 56, null, 51, null, 51, null, 55, null, 55, 55],
    leadNotes: [72, 70, 67, 70, 68, null, 67, 63, 67, 70, 72, null, 74, 72, 71, null],
    drive: 18,
  },
  encore_thunder: {
    bpm: 132,
    bassNotes: [45, 45, 45, 45, 43, 43, 43, 43, 41, 41, 41, 41, 40, 40, 40, 44],
    chordRoots: [57, null, 57, 57, 55, null, 55, 55, 53, null, 53, 53, 52, null, 52, 56],
    leadNotes: [69, 72, 76, null, 79, 76, 74, 71, 72, 76, 77, 76, 76, 74, 71, 76],
    drive: 25,
  },
};

const DISTORTION_CURVE_CACHE = new Map<number, Float32Array<ArrayBuffer>>();

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = Math.round(amount * 10);
  const cached = DISTORTION_CURVE_CACHE.get(key);
  if (cached) return cached;

  const samples = 4096;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  DISTORTION_CURVE_CACHE.set(key, curve);
  return curve;
}

function createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const bufferSize = Math.floor(ctx.sampleRate * 0.25);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const output = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    output[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function scheduleKick(ctx: BaseAudioContext, dest: AudioNode, time: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(140, time);
  osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
  gain.gain.setValueAtTime(0.45, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.2);
}

function scheduleSnare(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number
) {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1800;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.24, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.17);

  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(210, time);
  osc.frequency.exponentialRampToValueAtTime(110, time + 0.07);
  oscGain.gain.setValueAtTime(0.18, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.09);
}

function scheduleHiHat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  level: number
) {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 7200;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.06);
}

function scheduleBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  freq: number,
  dur: number
) {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(freq, time);
  filter.type = "lowpass";
  filter.frequency.value = 340;
  gain.gain.setValueAtTime(0.24, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur * 0.95);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + dur);
}

function schedulePowerChord(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  rootFreq: number,
  dur: number,
  drive: number,
  level: number
) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = "sawtooth";
  osc2.type = "sawtooth";
  osc1.frequency.setValueAtTime(rootFreq, time);
  osc2.frequency.setValueAtTime(rootFreq * 1.498, time);

  const shaper = ctx.createWaveShaper();
  shaper.curve = makeDistortionCurve(drive);
  shaper.oversample = "2x";

  const cabFilter = ctx.createBiquadFilter();
  cabFilter.type = "lowpass";
  cabFilter.frequency.setValueAtTime(2400, time);
  cabFilter.frequency.exponentialRampToValueAtTime(950, time + dur);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(level, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc1.connect(shaper);
  osc2.connect(shaper);
  shaper.connect(cabFilter);
  cabFilter.connect(gain);
  gain.connect(dest);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + dur + 0.02);
  osc2.stop(time + dur + 0.02);
}

function scheduleLeadNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  freq: number,
  dur: number,
  drive: number
) {
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(freq, time);

  const shaper = ctx.createWaveShaper();
  shaper.curve = makeDistortionCurve(drive * 0.8);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1450;
  filter.Q.value = 1.2;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.11, time + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc.connect(shaper);
  shaper.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(time);
  osc.stop(time + dur + 0.02);
}

class RockSynthEngine {
  private ctx: AudioContext | null = null;
  private loopGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private renderNonce = 0;
  private isPlaying = false;
  private volume = 0.45;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.loopGain = this.ctx.createGain();
      this.loopGain.gain.value = this.volume;
      this.loopGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = Math.max(0.4, this.volume);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async renderPatternBuffer(
    presetKey: string,
    bpm: number,
    sampleRate: number
  ): Promise<AudioBuffer> {
    const cacheKey = `${presetKey}:${bpm}:${sampleRate}`;
    const cached = this.bufferCache.get(cacheKey);
    if (cached) return cached;

    const pattern = PRESETS[presetKey] ?? PRESETS.midnight_shred;
    const stepSec = 60 / bpm / 2; // 8th-note step duration
    // Render 2 full cycles (32 steps) and slice the second cycle [16..32]
    // so decaying guitar/drum tails wrap seamlessly around the loop boundary!
    const totalSteps = 32;
    const totalDuration = totalSteps * stepSec;
    const offline = new OfflineAudioContext(
      2,
      Math.ceil(totalDuration * sampleRate),
      sampleRate
    );
    const noiseBuffer = createNoiseBuffer(offline);

    for (let step = 0; step < totalSteps; step++) {
      const t = step * stepSec;
      const idx = step % 16;

      if (idx === 0 || idx === 6 || idx === 8 || idx === 14) {
        scheduleKick(offline, offline.destination, t);
      }
      if (idx === 4 || idx === 12) {
        scheduleSnare(offline, offline.destination, noiseBuffer, t);
      }
      scheduleHiHat(
        offline,
        offline.destination,
        noiseBuffer,
        t,
        idx % 2 === 0 ? 0.08 : 0.045
      );

      const bassMidi = pattern.bassNotes[idx];
      if (bassMidi) {
        scheduleBass(offline, offline.destination, t, MIDI_TO_HZ(bassMidi), stepSec);
      }

      const chordRoot = pattern.chordRoots[idx];
      if (chordRoot) {
        schedulePowerChord(
          offline,
          offline.destination,
          t,
          MIDI_TO_HZ(chordRoot),
          stepSec * 1.9,
          pattern.drive,
          0.16
        );
      }

      const leadMidi = pattern.leadNotes[idx];
      if (leadMidi) {
        scheduleLeadNote(
          offline,
          offline.destination,
          t,
          MIDI_TO_HZ(leadMidi),
          stepSec * 1.4,
          pattern.drive
        );
      }
    }

    const fullRendered = await offline.startRendering();
    const cycleSamples = Math.round(16 * stepSec * sampleRate);
    const loopBuffer = new AudioBuffer({
      numberOfChannels: fullRendered.numberOfChannels,
      length: cycleSamples,
      sampleRate,
    });

    for (let ch = 0; ch < fullRendered.numberOfChannels; ch++) {
      const src = fullRendered.getChannelData(ch);
      const dst = loopBuffer.getChannelData(ch);
      // Take the second cycle (samples [cycleSamples .. 2*cycleSamples]) so reverb/tail wraps cleanly
      for (let i = 0; i < cycleSamples; i++) {
        dst[i] = src[cycleSamples + i] ?? 0;
      }
    }

    this.bufferCache.set(cacheKey, loopBuffer);
    return loopBuffer;
  }

  public unlockSync() {
    this.ensureContext();
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.loopGain && this.ctx) {
      this.loopGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.loopGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(
        Math.max(0.3, this.volume),
        this.ctx.currentTime,
        0.05
      );
    }
  }

  public fadeOutAndStop(durationMs = 360): Promise<void> {
    this.renderNonce++;
    return new Promise((resolve) => {
      const source = this.activeSource;
      if (!this.isPlaying || !source || !this.ctx || !this.loopGain) {
        this.stopLoop();
        resolve();
        return;
      }
      this.isPlaying = false;
      this.activeSource = null;

      const now = this.ctx.currentTime;
      const stopAt = now + durationMs / 1000;
      this.loopGain.gain.cancelScheduledValues(now);
      this.loopGain.gain.setValueAtTime(this.loopGain.gain.value, now);
      this.loopGain.gain.linearRampToValueAtTime(0.0001, stopAt);

      try {
        source.stop(stopAt + 0.02);
      } catch {
        // already stopped
      }

      window.setTimeout(() => {
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        resolve();
      }, durationMs + 30);
    });
  }

  public async startLoop(
    presetKey: string,
    bpmOverride?: number,
    fadeInMs = 520,
    targetVolume?: number
  ): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.loopGain) return false;

    const myNonce = ++this.renderNonce;
    this.stopSourceOnly();

    if (typeof targetVolume === "number") {
      this.volume = Math.max(0, Math.min(1, targetVolume));
    }

    const safePreset = PRESETS[presetKey] ? presetKey : "midnight_shred";
    const pattern = PRESETS[safePreset];
    const bpm =
      bpmOverride && bpmOverride >= 70 && bpmOverride <= 200
        ? bpmOverride
        : pattern.bpm;

    try {
      const loopBuffer = await this.renderPatternBuffer(
        safePreset,
        bpm,
        ctx.sampleRate
      );

      // Abort if another play/stop happened while rendering
      if (myNonce !== this.renderNonce) return false;

      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createBufferSource();
      source.buffer = loopBuffer;
      source.loop = true;
      source.connect(this.loopGain);

      const now = ctx.currentTime;
      this.loopGain.gain.cancelScheduledValues(now);
      if (fadeInMs > 0) {
        this.loopGain.gain.setValueAtTime(0.0001, now);
        this.loopGain.gain.linearRampToValueAtTime(
          Math.max(0.0001, this.volume),
          now + fadeInMs / 1000
        );
      } else {
        this.loopGain.gain.setValueAtTime(this.volume, now);
      }

      source.start(now);
      this.activeSource = source;
      this.isPlaying = true;
      return true;
    } catch {
      this.isPlaying = false;
      return false;
    }
  }

  private stopSourceOnly() {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    this.isPlaying = false;
  }

  public stopLoop() {
    this.renderNonce++;
    this.stopSourceOnly();
  }

  public strumChord(rootMidi: number, drive = 32) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + 0.01;
    const notes = [rootMidi, rootMidi + 7, rootMidi + 12, rootMidi + 19];
    notes.forEach((midi, i) => {
      schedulePowerChord(
        ctx,
        this.sfxGain!,
        now + i * 0.018,
        MIDI_TO_HZ(midi),
        1.15,
        drive,
        0.13
      );
    });
  }

  public playShredFill() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + 0.01;
    const pentatonic = [64, 67, 69, 71, 74, 76, 79, 76, 79, 83];
    pentatonic.forEach((midi, i) => {
      scheduleLeadNote(ctx, this.sfxGain!, now + i * 0.075, MIDI_TO_HZ(midi), 0.16, 36);
    });
    this.strumChord(52, 34);
  }
}

export const rockSynth = new RockSynthEngine();

export const SYNTH_PRESET_OPTIONS = [
  { value: "midnight_shred", label: "Midnight Shred (F#m • 134 BPM)" },
  { value: "du_anthem", label: "DU Anthem (Em • 128 BPM)" },
  { value: "monsoon_riff", label: "Monsoon Fuzz Riff (Am • 112 BPM)" },
  { value: "neon_mosh", label: "Shahbagh Mosh Punk (Dm • 142 BPM)" },
  { value: "electric_rebellion", label: "Prog Power Chords (Bm • 118 BPM)" },
  { value: "crimson_ballad", label: "High-Voltage Shred (Em • 146 BPM)" },
  { value: "curzon_echo", label: "Curzon Psychedelic Echo (Gm • 108 BPM)" },
  { value: "dhaka_groove", label: "Dhaka Marshall Groove (Cm • 122 BPM)" },
  { value: "encore_thunder", label: "Stadium Encore (Am • 132 BPM)" },
] as const;
