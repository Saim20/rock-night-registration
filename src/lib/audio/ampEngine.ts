// Studio-grade Web Audio API Guitar Amp, Stompbox FX, Drum Machine & Multi-Layer Loop Station.
// Signal flow:
//   [Live Guitar / Dry Loop BufferSource] -> preGain -> tubeShaper -> cabFilter -> (dry + echo + chorus) -> masterGain -> analyser -> destination
// Changing DRIVE, TONE, CHANNEL, ECHO, or CHORUS modifies BOTH live playing AND looping audio in real time!
// Drum loops and recorded guitar loops run via native AudioBufferSourceNode (loop = true) on the audio hardware thread (no background-tab slowdown).

export type AmpChannel = "clean" | "crunch" | "metal";
export type DrumStyle = "off" | "rock" | "punk" | "halftime";

export type LoopEvent = {
  offsetSec: number; // 0 .. loopDurationSec
  kind: "chord" | "note" | "shred";
  midi: number;
};

export type AmpSettings = {
  channel: AmpChannel;
  drive: number; // 0..100
  tone: number; // 0..100
  echoOn: boolean;
  chorusOn: boolean;
  masterVolume: number; // 0..1
};

const MIDI_TO_HZ = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// Asymmetric soft/hard tube clipping waveshaper that responds dramatically to input gain & drive
function createTubeCurve(drive01: number, channel: AmpChannel): Float32Array<ArrayBuffer> {
  const samples = 8192;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);

  // Clean channel stays mostly linear until high drive; crunch adds warm odd/even saturation; metal clips aggressively
  const hardness =
    channel === "clean"
      ? 0.6 + drive01 * 5.5
      : channel === "crunch"
        ? 3.0 + drive01 * 22
        : 9.0 + drive01 * 55;

  const asymmetry = channel === "clean" ? 0.04 : channel === "crunch" ? 0.14 : 0.22;

  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    if (channel === "clean" && drive01 < 0.08) {
      curve[i] = x;
    } else {
      // Tube-style asymmetric tanh saturation
      const shifted = x + asymmetry * x * x;
      curve[i] = Math.tanh(shifted * hardness) / Math.tanh(hardness);
    }
  }
  return curve;
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds = 0.6): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

// Pluck-like dry electric guitar string generator (rich pick transient + harmonics, pre-distortion!)
function scheduleDryGuitarNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  freq: number,
  dur: number,
  velocity = 0.35
) {
  // Fundamental + bright bridge-pickup harmonic
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const osc3 = ctx.createOscillator();

  osc1.type = "triangle";
  osc2.type = "sawtooth";
  osc3.type = "sine";

  osc1.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq, time);
  osc2.detune.setValueAtTime(5, time);
  osc3.frequency.setValueAtTime(freq * 2, time);

  // Pick pluck filter envelope (bright attack decaying into warm string sustain)
  const stringFilter = ctx.createBiquadFilter();
  stringFilter.type = "lowpass";
  stringFilter.frequency.setValueAtTime(Math.min(6200, freq * 14), time);
  stringFilter.frequency.exponentialRampToValueAtTime(
    Math.max(420, freq * 2.8),
    time + Math.min(0.45, dur * 0.6)
  );
  stringFilter.Q.value = 1.1;

  const mix1 = ctx.createGain();
  const mix2 = ctx.createGain();
  const mix3 = ctx.createGain();
  mix1.gain.value = 0.52;
  mix2.gain.value = 0.36;
  mix3.gain.value = 0.14;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity, time + 0.007);
  env.gain.exponentialRampToValueAtTime(velocity * 0.55, time + 0.12);
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  osc1.connect(mix1);
  osc2.connect(mix2);
  osc3.connect(mix3);
  mix1.connect(stringFilter);
  mix2.connect(stringFilter);
  mix3.connect(stringFilter);
  stringFilter.connect(env);
  env.connect(dest);

  osc1.start(time);
  osc2.start(time);
  osc3.start(time);
  osc1.stop(time + dur + 0.02);
  osc2.stop(time + dur + 0.02);
  osc3.stop(time + dur + 0.02);
}

function scheduleDryPowerChord(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  rootMidi: number,
  dur = 1.05
) {
  // Authentic power chord: root + fifth + octave with crisp downstroke strum offset
  const notes = [rootMidi, rootMidi + 7, rootMidi + 12];
  notes.forEach((midi, i) => {
    scheduleDryGuitarNote(
      ctx,
      dest,
      time + i * 0.014,
      MIDI_TO_HZ(midi),
      dur,
      i === 0 ? 0.34 : 0.25
    );
  });
}

function scheduleDryShred(ctx: BaseAudioContext, dest: AudioNode, time: number) {
  const run = [64, 67, 69, 71, 74, 76, 79, 76, 79, 83, 88];
  run.forEach((midi, i) => {
    scheduleDryGuitarNote(
      ctx,
      dest,
      time + i * 0.068,
      MIDI_TO_HZ(midi),
      0.22,
      0.32
    );
  });
}

function scheduleKick(ctx: BaseAudioContext, dest: AudioNode, time: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(148, time);
  osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
  gain.gain.setValueAtTime(0.6, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.22);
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
  filter.frequency.value = 1850;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.32, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.18);

  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = "triangle";
  body.frequency.setValueAtTime(200, time);
  body.frequency.exponentialRampToValueAtTime(105, time + 0.07);
  bodyGain.gain.setValueAtTime(0.24, time);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
  body.connect(bodyGain);
  bodyGain.connect(dest);
  body.start(time);
  body.stop(time + 0.1);
}

function scheduleHiHat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  accent: boolean
) {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 7600;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(accent ? 0.12 : 0.06, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + (accent ? 0.08 : 0.045));
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.09);
}

export const PRESET_LOOP_RIFFS: {
  id: string;
  name: string;
  bpm: number;
  drumStyle: DrumStyle;
  channel: AmpChannel;
  drive: number;
  events: (beatSec: number) => LoopEvent[];
}[] = [
  {
    id: "dhaka-anthem",
    name: "Dhaka Anthem",
    bpm: 124,
    drumStyle: "rock",
    channel: "crunch",
    drive: 62,
    events: (b) => [
      { offsetSec: 0 * b, kind: "chord", midi: 52 }, // E5
      { offsetSec: 1.5 * b, kind: "chord", midi: 52 },
      { offsetSec: 2 * b, kind: "chord", midi: 55 }, // G5
      { offsetSec: 4 * b, kind: "chord", midi: 57 }, // A5
      { offsetSec: 6 * b, kind: "chord", midi: 50 }, // D5
      { offsetSec: 7.5 * b, kind: "chord", midi: 52 },
    ],
  },
  {
    id: "mosh-pit",
    name: "Heavy Mosh",
    bpm: 142,
    drumStyle: "punk",
    channel: "metal",
    drive: 88,
    events: (b) => [
      { offsetSec: 0 * b, kind: "chord", midi: 52 },
      { offsetSec: 0.5 * b, kind: "chord", midi: 52 },
      { offsetSec: 1.5 * b, kind: "chord", midi: 53 }, // F5
      { offsetSec: 2 * b, kind: "chord", midi: 55 }, // G5
      { offsetSec: 3.5 * b, kind: "chord", midi: 53 },
      { offsetSec: 4 * b, kind: "chord", midi: 52 },
      { offsetSec: 5 * b, kind: "chord", midi: 57 }, // A5
      { offsetSec: 6 * b, kind: "chord", midi: 55 },
      { offsetSec: 7 * b, kind: "chord", midi: 50 },
    ],
  },
  {
    id: "campus-ballad",
    name: "Clean Ballad",
    bpm: 100,
    drumStyle: "halftime",
    channel: "clean",
    drive: 15,
    events: (b) => [
      { offsetSec: 0 * b, kind: "chord", midi: 52 },
      { offsetSec: 1 * b, kind: "note", midi: 71 },
      { offsetSec: 2 * b, kind: "chord", midi: 48 }, // C5
      { offsetSec: 3 * b, kind: "note", midi: 72 },
      { offsetSec: 4 * b, kind: "chord", midi: 55 }, // G5
      { offsetSec: 5 * b, kind: "note", midi: 74 },
      { offsetSec: 6 * b, kind: "chord", midi: 50 }, // D5
      { offsetSec: 7 * b, kind: "note", midi: 71 },
    ],
  },
];

class AmpRigEngine {
  private ctx: AudioContext | null = null;
  private ampInput: GainNode | null = null;
  private preGain: GainNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private midEq: BiquadFilterNode | null = null;
  private cabFilter: BiquadFilterNode | null = null;
  private postGain: GainNode | null = null;

  // FX: Echo (Delay)
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;

  // FX: Chorus
  private chorusDelay: DelayNode | null = null;
  private chorusLfo: OscillatorNode | null = null;
  private chorusLfoDepth: GainNode | null = null;
  private chorusWet: GainNode | null = null;

  // Master & Analyser
  private masterGain: GainNode | null = null;
  private drumGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  // Looping sources (hardware audio thread!)
  private drumSource: AudioBufferSourceNode | null = null;
  private guitarLoopSource: AudioBufferSourceNode | null = null;
  private drumCache = new Map<string, AudioBuffer>();
  private loopStartAudioTime = 0;

  // Settings & Looper State
  private settings: AmpSettings = {
    channel: "crunch",
    drive: 55,
    tone: 65,
    echoOn: false,
    chorusOn: false,
    masterVolume: 0.72,
  };

  private bpm = 124;
  private drumStyle: DrumStyle = "off";
  private layers: LoopEvent[][] = [];
  private isLoopPlaying = false;
  private isRecording = false;
  private activeRecordLayer: LoopEvent[] = [];
  private recordStartAudioTime = 0;
  private loopBars = 2; // 8 beats per loop cycle (tight, musical, super snappy to record!)

  public getLoopDurationSec(): number {
    return (60 / this.bpm) * 4 * this.loopBars;
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.ampInput = ctx.createGain();
      this.preGain = ctx.createGain();
      this.shaper = ctx.createWaveShaper();
      this.shaper.oversample = "4x";

      this.midEq = ctx.createBiquadFilter();
      this.midEq.type = "peaking";
      this.midEq.frequency.value = 850;
      this.midEq.Q.value = 1.0;

      this.cabFilter = ctx.createBiquadFilter();
      this.cabFilter.type = "lowpass";
      this.cabFilter.Q.value = 0.85;

      this.postGain = ctx.createGain();

      // Echo stompbox
      this.echoDelay = ctx.createDelay(1.5);
      this.echoDelay.delayTime.value = (60 / this.bpm) * 0.75; // Dotted 8th rock delay!
      this.echoFeedback = ctx.createGain();
      this.echoFeedback.gain.value = 0.36;
      this.echoWet = ctx.createGain();
      this.echoWet.gain.value = 0;

      // Chorus stompbox
      this.chorusDelay = ctx.createDelay(0.1);
      this.chorusDelay.delayTime.value = 0.018;
      this.chorusLfo = ctx.createOscillator();
      this.chorusLfo.type = "sine";
      this.chorusLfo.frequency.value = 1.8;
      this.chorusLfoDepth = ctx.createGain();
      this.chorusLfoDepth.gain.value = 0.004;
      this.chorusWet = ctx.createGain();
      this.chorusWet.gain.value = 0;
      this.chorusLfo.connect(this.chorusLfoDepth);
      this.chorusLfoDepth.connect(this.chorusDelay.delayTime);
      this.chorusLfo.start();

      // Master bus + Drum bus + Analyser
      this.masterGain = ctx.createGain();
      this.drumGain = ctx.createGain();
      this.drumGain.gain.value = 0.52;

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.78;

      // Wire main guitar chain
      this.ampInput.connect(this.preGain);
      this.preGain.connect(this.shaper);
      this.shaper.connect(this.midEq);
      this.midEq.connect(this.cabFilter);
      this.cabFilter.connect(this.postGain);

      // Dry to master
      this.postGain.connect(this.masterGain);

      // Echo send
      this.postGain.connect(this.echoDelay);
      this.echoDelay.connect(this.echoFeedback);
      this.echoFeedback.connect(this.echoDelay);
      this.echoDelay.connect(this.echoWet);
      this.echoWet.connect(this.masterGain);

      // Chorus send
      this.postGain.connect(this.chorusDelay);
      this.chorusDelay.connect(this.chorusWet);
      this.chorusWet.connect(this.masterGain);

      // Master + Drums -> Analyser -> Speakers
      this.masterGain.connect(this.analyser);
      this.drumGain.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      this.applyAmpSettings();
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public updateSettings(partial: Partial<AmpSettings>) {
    this.settings = { ...this.settings, ...partial };
    if (this.ctx) {
      this.applyAmpSettings();
    }
  }

  private applyAmpSettings() {
    if (
      !this.ctx ||
      !this.preGain ||
      !this.shaper ||
      !this.midEq ||
      !this.cabFilter ||
      !this.postGain ||
      !this.echoWet ||
      !this.chorusWet ||
      !this.masterGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const d = Math.max(0, Math.min(1, this.settings.drive / 100));
    const t = Math.max(0, Math.min(1, this.settings.tone / 100));
    const ch = this.settings.channel;

    // REAL unmistakable drive response: huge pre-gain push + tube waveshaper curve + makeup gain!
    const pre =
      ch === "clean"
        ? 0.45 + d * 2.4
        : ch === "crunch"
          ? 1.4 + d * 6.8
          : 3.2 + d * 13.5;

    const makeup =
      ch === "clean"
        ? 1.05 - d * 0.25
        : ch === "crunch"
          ? 0.72 - d * 0.16
          : 0.56 - d * 0.12;

    this.preGain.gain.setTargetAtTime(pre, now, 0.025);
    this.shaper.curve = createTubeCurve(d, ch);
    this.postGain.gain.setTargetAtTime(Math.max(0.25, makeup), now, 0.025);

    // Channel EQ character (metal mid-scoop, crunch mid-punch, clean neutral)
    const midGainDb = ch === "metal" ? -5.5 : ch === "crunch" ? 3.5 : 0;
    this.midEq.gain.setTargetAtTime(midGainDb, now, 0.03);

    // Tone knob sweeps guitar cabinet speaker presence from 750Hz warm to 4900Hz biting bright
    const cutoffHz = 750 * Math.pow(4900 / 750, t);
    this.cabFilter.frequency.setTargetAtTime(cutoffHz, now, 0.025);

    // Stompboxes
    this.echoWet.gain.setTargetAtTime(this.settings.echoOn ? 0.42 : 0, now, 0.03);
    this.chorusWet.gain.setTargetAtTime(this.settings.chorusOn ? 0.48 : 0, now, 0.03);
    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, now, 0.03);
  }

  public setBpm(nextBpm: number) {
    this.bpm = Math.max(80, Math.min(165, Math.round(nextBpm)));
    if (this.echoDelay && this.ctx) {
      this.echoDelay.delayTime.setTargetAtTime(
        Math.min(1.2, (60 / this.bpm) * 0.75),
        this.ctx.currentTime,
        0.04
      );
    }
    if (this.drumStyle !== "off") {
      void this.setDrumStyle(this.drumStyle);
    }
  }

  public strumChord(rootMidi: number) {
    const ctx = this.ensureGraph();
    if (!ctx || !this.ampInput) return;
    const now = ctx.currentTime + 0.005;
    scheduleDryPowerChord(ctx, this.ampInput, now, rootMidi, 1.15);
    this.captureEvent("chord", rootMidi);
  }

  public playLeadNote(midi: number) {
    const ctx = this.ensureGraph();
    if (!ctx || !this.ampInput) return;
    const now = ctx.currentTime + 0.005;
    scheduleDryGuitarNote(ctx, this.ampInput, now, MIDI_TO_HZ(midi), 0.55, 0.4);
    this.captureEvent("note", midi);
  }

  public playShred() {
    const ctx = this.ensureGraph();
    if (!ctx || !this.ampInput) return;
    const now = ctx.currentTime + 0.005;
    scheduleDryShred(ctx, this.ampInput, now);
    this.captureEvent("shred", 64);
  }

  public playWhammyDive() {
    const ctx = this.ensureGraph();
    if (!ctx || !this.ampInput) return;
    const now = ctx.currentTime + 0.005;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();
    osc1.type = "sawtooth";
    osc2.type = "sawtooth";
    osc1.frequency.setValueAtTime(MIDI_TO_HZ(64), now);
    osc2.frequency.setValueAtTime(MIDI_TO_HZ(71), now);
    // Dramatic dive-bomb down an octave and back up
    osc1.frequency.exponentialRampToValueAtTime(MIDI_TO_HZ(46), now + 0.65);
    osc2.frequency.exponentialRampToValueAtTime(MIDI_TO_HZ(53), now + 0.65);
    osc1.frequency.exponentialRampToValueAtTime(MIDI_TO_HZ(64), now + 0.95);
    osc2.frequency.exponentialRampToValueAtTime(MIDI_TO_HZ(71), now + 0.95);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.36, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.001, now + 1.1);

    osc1.connect(env);
    osc2.connect(env);
    env.connect(this.ampInput);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.12);
    osc2.stop(now + 1.12);
  }

  public playCrowdCheer() {
    const ctx = this.ensureGraph();
    if (!ctx || !this.analyser) return;
    const now = ctx.currentTime + 0.01;
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 2.2);

    const bp1 = ctx.createBiquadFilter();
    bp1.type = "bandpass";
    bp1.frequency.setValueAtTime(650, now);
    bp1.frequency.linearRampToValueAtTime(1250, now + 0.6);
    bp1.frequency.linearRampToValueAtTime(800, now + 2.0);
    bp1.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.34, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.15);

    noise.connect(bp1);
    bp1.connect(gain);
    gain.connect(this.analyser);
    noise.start(now);
    noise.stop(now + 2.2);
  }

  private captureEvent(kind: LoopEvent["kind"], midi: number) {
    if (!this.isRecording || !this.ctx) return;
    const dur = this.getLoopDurationSec();
    const rawOffset = this.ctx.currentTime - this.recordStartAudioTime;
    const wrapped = ((rawOffset % dur) + dur) % dur;
    // Slight 16th-note gentle quantization so loops feel super groovy and tight!
    const sixteenth = 60 / this.bpm / 4;
    const quantized = Math.round(wrapped / sixteenth) * sixteenth;
    this.activeRecordLayer.push({
      offsetSec: quantized >= dur ? 0 : quantized,
      kind,
      midi,
    });
  }

  // Drum Backing Engine (rendered to seamless AudioBuffer, zero background-tab slowdown!)
  public async setDrumStyle(style: DrumStyle) {
    this.drumStyle = style;
    this.stopDrums();
    if (style === "off") return;

    const ctx = this.ensureGraph();
    if (!ctx || !this.drumGain) return;

    const cacheKey = `${style}:${this.bpm}:${ctx.sampleRate}`;
    let buf = this.drumCache.get(cacheKey);
    if (!buf) {
      const stepSec = 60 / this.bpm / 2; // 8th-note steps (16 steps = 2 bars)
      const totalSteps = 16;
      const totalDur = totalSteps * stepSec;
      const offline = new OfflineAudioContext(
        2,
        Math.ceil(totalDur * ctx.sampleRate),
        ctx.sampleRate
      );
      const noise = createNoiseBuffer(offline, 0.25);

      for (let i = 0; i < totalSteps; i++) {
        const t = i * stepSec;
        if (style === "rock") {
          if (i === 0 || i === 6 || i === 8 || i === 14) scheduleKick(offline, offline.destination, t);
          if (i === 4 || i === 12) scheduleSnare(offline, offline.destination, noise, t);
          scheduleHiHat(offline, offline.destination, noise, t, i % 2 === 0);
        } else if (style === "punk") {
          if (i === 0 || i === 2 || i === 6 || i === 8 || i === 10 || i === 14) {
            scheduleKick(offline, offline.destination, t);
          }
          if (i === 4 || i === 12) scheduleSnare(offline, offline.destination, noise, t);
          scheduleHiHat(offline, offline.destination, noise, t, true);
        } else if (style === "halftime") {
          if (i === 0 || i === 5 || i === 10) scheduleKick(offline, offline.destination, t);
          if (i === 8) scheduleSnare(offline, offline.destination, noise, t);
          if (i % 2 === 0) scheduleHiHat(offline, offline.destination, noise, t, i % 4 === 0);
        }
      }

      buf = await offline.startRendering();
      this.drumCache.set(cacheKey, buf);
    }

    if (this.drumStyle !== style) return;

    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    source.connect(this.drumGain);
    const startAt = ctx.currentTime;
    source.start(startAt);
    this.drumSource = source;
    if (!this.isLoopPlaying && !this.isRecording) {
      this.loopStartAudioTime = startAt;
    }
  }

  public stopDrums() {
    if (this.drumSource) {
      try {
        this.drumSource.stop();
        this.drumSource.disconnect();
      } catch {
        // ignore
      }
      this.drumSource = null;
    }
  }

  // Looper Recording & Multi-Layer AudioBuffer Playback
  public startRecording() {
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.activeRecordLayer = [];
    this.isRecording = true;
    this.recordStartAudioTime = this.isLoopPlaying ? this.loopStartAudioTime : ctx.currentTime;
    if (!this.isLoopPlaying) {
      this.loopStartAudioTime = this.recordStartAudioTime;
    }
  }

  public async commitRecording(): Promise<number> {
    if (!this.isRecording) return this.layers.length;
    this.isRecording = false;
    if (this.activeRecordLayer.length > 0) {
      this.layers = [...this.layers, [...this.activeRecordLayer]];
      this.activeRecordLayer = [];
      await this.playGuitarLoop();
    }
    return this.layers.length;
  }

  public async loadPresetRiff(presetId: string): Promise<{
    bpm: number;
    drumStyle: DrumStyle;
    channel: AmpChannel;
    drive: number;
    layerCount: number;
  } | null> {
    const preset = PRESET_LOOP_RIFFS.find((p) => p.id === presetId);
    if (!preset) return null;
    this.isRecording = false;
    this.activeRecordLayer = [];
    this.bpm = preset.bpm;
    this.updateSettings({ channel: preset.channel, drive: preset.drive });
    const beatSec = 60 / this.bpm;
    this.layers = [preset.events(beatSec)];
    await this.setDrumStyle(preset.drumStyle);
    await this.playGuitarLoop();
    return {
      bpm: preset.bpm,
      drumStyle: preset.drumStyle,
      channel: preset.channel,
      drive: preset.drive,
      layerCount: this.layers.length,
    };
  }

  public async playGuitarLoop() {
    const ctx = this.ensureGraph();
    if (!ctx || !this.ampInput) return;
    this.stopGuitarLoopOnly();

    const allEvents = this.layers.flat();
    if (allEvents.length === 0) {
      this.isLoopPlaying = false;
      return;
    }

    const dur = this.getLoopDurationSec();
    // Render 2 cycles dry and take the 2nd cycle so chords crossing the bar line wrap cleanly!
    const offline = new OfflineAudioContext(
      2,
      Math.ceil(dur * 2 * ctx.sampleRate),
      ctx.sampleRate
    );

    for (let cycle = 0; cycle < 2; cycle++) {
      const cycleOffset = cycle * dur;
      for (const ev of allEvents) {
        const t = cycleOffset + ev.offsetSec;
        if (ev.kind === "chord") {
          scheduleDryPowerChord(offline, offline.destination, t, ev.midi, 1.05);
        } else if (ev.kind === "note") {
          scheduleDryGuitarNote(
            offline,
            offline.destination,
            t,
            MIDI_TO_HZ(ev.midi),
            0.52,
            0.38
          );
        } else {
          scheduleDryShred(offline, offline.destination, t);
        }
      }
    }

    const rendered = await offline.startRendering();
    const cycleSamples = Math.round(dur * ctx.sampleRate);
    const loopBuffer = new AudioBuffer({
      numberOfChannels: rendered.numberOfChannels,
      length: cycleSamples,
      sampleRate: ctx.sampleRate,
    });

    for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
      const src = rendered.getChannelData(ch);
      const dst = loopBuffer.getChannelData(ch);
      for (let i = 0; i < cycleSamples; i++) {
        dst[i] = src[cycleSamples + i] ?? 0;
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = loopBuffer;
    source.loop = true;
    // Routed INTO live ampInput so DRIVE, TONE, ECHO, CHORUS reshape the loop LIVE!
    source.connect(this.ampInput);

    const now = ctx.currentTime;
    source.start(now);
    this.guitarLoopSource = source;
    this.loopStartAudioTime = now;
    this.isLoopPlaying = true;
  }

  private stopGuitarLoopOnly() {
    if (this.guitarLoopSource) {
      try {
        this.guitarLoopSource.stop();
        this.guitarLoopSource.disconnect();
      } catch {
        // ignore
      }
      this.guitarLoopSource = null;
    }
    this.isLoopPlaying = false;
  }

  public stopAllLoopPlayback() {
    this.isRecording = false;
    this.activeRecordLayer = [];
    this.stopGuitarLoopOnly();
    this.stopDrums();
  }

  public async undoLastLayer(): Promise<number> {
    if (this.layers.length === 0) return 0;
    this.layers = this.layers.slice(0, -1);
    if (this.layers.length === 0) {
      this.stopGuitarLoopOnly();
    } else if (this.isLoopPlaying) {
      await this.playGuitarLoop();
    }
    return this.layers.length;
  }

  public clearLoop() {
    this.isRecording = false;
    this.activeRecordLayer = [];
    this.layers = [];
    this.stopGuitarLoopOnly();
  }

  public getLoopProgress01(): number {
    if (!this.ctx || (!this.isLoopPlaying && !this.isRecording && this.drumStyle === "off")) {
      return 0;
    }
    const dur = this.getLoopDurationSec();
    const elapsed = Math.max(0, this.ctx.currentTime - this.loopStartAudioTime);
    return (elapsed % dur) / dur;
  }

  public getLayerCount(): number {
    return this.layers.length;
  }
}

export const ampRig = new AmpRigEngine();
