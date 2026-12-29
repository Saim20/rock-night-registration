"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Circle,
  Drum,
  Flame,
  Lightbulb,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Waves,
  Zap,
} from "lucide-react";
import {
  PRESET_LOOP_RIFFS,
  ampRig,
  type AmpChannel,
  type DrumStyle,
} from "@/lib/audio/ampEngine";
import { useStageExperience } from "@/components/StageExperienceProvider";

const CHORDS = [
  { name: "E5", midi: 52, key: "1" },
  { name: "F5", midi: 53, key: "2" },
  { name: "G5", midi: 55, key: "3" },
  { name: "A5", midi: 57, key: "4" },
  { name: "B5", midi: 59, key: "5" },
  { name: "C5", midi: 48, key: "6" },
  { name: "D5", midi: 50, key: "7" },
  { name: "E5+", midi: 64, key: "8" },
];

const LEAD_NOTES = [
  { name: "E", midi: 64, key: "A" },
  { name: "G", midi: 67, key: "S" },
  { name: "A", midi: 69, key: "D" },
  { name: "B", midi: 71, key: "F" },
  { name: "D", midi: 74, key: "G" },
  { name: "E+", midi: 76, key: "H" },
  { name: "G+", midi: 79, key: "J" },
];

const CHANNELS: { id: AmpChannel; label: string }[] = [
  { id: "clean", label: "Clean" },
  { id: "crunch", label: "Crunch" },
  { id: "metal", label: "Metal" },
];

const DRUMS: { id: DrumStyle; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "rock", label: "Rock" },
  { id: "punk", label: "Punk" },
  { id: "halftime", label: "Groove" },
];

export function InteractiveStageAmp() {
  const {
    stageLightsOn,
    lightersUp,
    loginModalOpen,
    isPlaying: siteMusicPlaying,
    togglePlay: toggleSiteMusic,
    toggleStageLights,
    toggleLightersUp,
  } = useStageExperience();

  // Amp Head State
  const [channel, setChannel] = useState<AmpChannel>("crunch");
  const [drive, setDrive] = useState(55);
  const [tone, setTone] = useState(65);
  const [echoOn, setEchoOn] = useState(false);
  const [chorusOn, setChorusOn] = useState(false);

  // Looper & Drums State
  const [bpm, setBpm] = useState(124);
  const [drumStyle, setDrumStyle] = useState<DrumStyle>("off");
  const [isRecording, setIsRecording] = useState(false);
  const [isLoopPlaying, setIsLoopPlaying] = useState(false);
  const [layerCount, setLayerCount] = useState(0);
  const [activeBeat, setActiveBeat] = useState(-1);
  const [activePad, setActivePad] = useState<string | null>(null);
  const [statusLabel, setStatusLabel] = useState("Ready to jam");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const siteMusicPausedByAmpRef = useRef(false);
  const prevBeatRef = useRef(-1);

  // Silence background site track gently when user jams on the Amp so audio never clashes
  const pauseSiteMusicIfPlaying = useCallback(() => {
    if (siteMusicPlaying && !siteMusicPausedByAmpRef.current) {
      siteMusicPausedByAmpRef.current = true;
      toggleSiteMusic();
    }
  }, [siteMusicPlaying, toggleSiteMusic]);

  // Stop loops cleanly when leaving /amp page
  useEffect(() => {
    return () => {
      ampRig.stopAllLoopPlayback();
    };
  }, []);

  // Push live knob / stompbox changes immediately into the audio signal chain
  useEffect(() => {
    ampRig.updateSettings({
      channel,
      drive,
      tone,
      echoOn,
      chorusOn,
    });
  }, [channel, drive, tone, echoOn, chorusOn]);

  // Real-time Oscilloscope + Loop Playhead Animation Frame (updates React only on beat changes)
  useEffect(() => {
    let rafId = 0;
    const dataArray = new Uint8Array(256);

    const draw = () => {
      const running = isRecording || isLoopPlaying || drumStyle !== "off";
      const nextBeat = running
        ? Math.floor(ampRig.getLoopProgress01() * 8) % 8
        : -1;
      if (nextBeat !== prevBeatRef.current) {
        prevBeatRef.current = nextBeat;
        setActiveBeat(nextBeat);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx2d = canvas.getContext("2d");
        if (ctx2d) {
          const w = canvas.width;
          const h = canvas.height;
          ctx2d.clearRect(0, 0, w, h);

          // Subtle Sense it amber reticle line
          ctx2d.strokeStyle = "rgba(254, 180, 0, 0.22)";
          ctx2d.lineWidth = 1;
          ctx2d.beginPath();
          ctx2d.moveTo(0, h / 2);
          ctx2d.lineTo(w, h / 2);
          ctx2d.stroke();

          const analyser = ampRig.getAnalyser();
          if (analyser) {
            analyser.getByteTimeDomainData(dataArray);
            ctx2d.lineWidth = 2.5;
            ctx2d.strokeStyle = isRecording
              ? "#FF8A70"
              : channel === "metal"
                ? "#FEB400"
                : "#FFFFFF";
            ctx2d.beginPath();
            const slice = w / dataArray.length;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              const x = i * slice;
              const y = h / 2 + v * (h * 0.44);
              if (i === 0) ctx2d.moveTo(x, y);
              else ctx2d.lineTo(x, y);
            }
            ctx2d.stroke();
          }
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [channel, isRecording, isLoopPlaying, drumStyle]);

  const flashPad = useCallback((label: string) => {
    setActivePad(label);
    setStatusLabel(label);
    window.setTimeout(() => {
      setActivePad((curr) => (curr === label ? null : curr));
    }, 180);
  }, []);

  const triggerChord = useCallback(
    (name: string, midi: number) => {
      pauseSiteMusicIfPlaying();
      ampRig.strumChord(midi);
      flashPad(name);
    },
    [pauseSiteMusicIfPlaying, flashPad]
  );

  const triggerLead = useCallback(
    (name: string, midi: number) => {
      pauseSiteMusicIfPlaying();
      ampRig.playLeadNote(midi);
      flashPad(`Lead ${name}`);
    },
    [pauseSiteMusicIfPlaying, flashPad]
  );

  // Keyboard playable shortcuts: 1-8 for Chords, A-J for Lead Scale
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || loginModalOpen) {
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const upper = e.key.toUpperCase();
      const chord = CHORDS.find((c) => c.key === upper);
      if (chord) {
        triggerChord(chord.name, chord.midi);
        return;
      }
      const lead = LEAD_NOTES.find((n) => n.key === upper);
      if (lead) {
        triggerLead(lead.name, lead.midi);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerChord, triggerLead, loginModalOpen]);

  async function handleDrumSelect(style: DrumStyle) {
    pauseSiteMusicIfPlaying();
    setDrumStyle(style);
    await ampRig.setDrumStyle(style);
    setStatusLabel(style === "off" ? "Drums off" : `${style} beat`);
  }

  function handleBpmChange(next: number) {
    setBpm(next);
    ampRig.setBpm(next);
  }

  async function handleToggleRecord() {
    pauseSiteMusicIfPlaying();
    if (!isRecording) {
      ampRig.startRecording();
      setIsRecording(true);
      setStatusLabel(layerCount > 0 ? "Overdubbing" : "Recording 2-bar loop");
    } else {
      const count = await ampRig.commitRecording();
      setIsRecording(false);
      setLayerCount(count);
      setIsLoopPlaying(count > 0);
      setStatusLabel(count > 0 ? `Looping (${count} layers)` : "Nothing recorded");
    }
  }

  async function handleToggleLoopPlay() {
    pauseSiteMusicIfPlaying();
    if (isRecording) {
      await handleToggleRecord();
      return;
    }
    if (isLoopPlaying || drumStyle !== "off") {
      ampRig.stopAllLoopPlayback();
      setIsLoopPlaying(false);
      setDrumStyle("off");
      setStatusLabel("Stopped");
    } else if (layerCount > 0) {
      await ampRig.playGuitarLoop();
      setIsLoopPlaying(true);
      setStatusLabel(`Looping (${layerCount} layers)`);
    }
  }

  async function handleUndoLayer() {
    const remaining = await ampRig.undoLastLayer();
    setLayerCount(remaining);
    if (remaining === 0) setIsLoopPlaying(false);
    setStatusLabel(remaining > 0 ? `Undone (${remaining} left)` : "Loop empty");
  }

  function handleClearLoop() {
    ampRig.clearLoop();
    setIsRecording(false);
    setIsLoopPlaying(false);
    setLayerCount(0);
    setStatusLabel("Loop cleared");
  }

  async function handleLoadPreset(presetId: string) {
    pauseSiteMusicIfPlaying();
    const res = await ampRig.loadPresetRiff(presetId);
    if (!res) return;
    setBpm(res.bpm);
    setDrumStyle(res.drumStyle);
    setChannel(res.channel);
    setDrive(res.drive);
    setLayerCount(res.layerCount);
    setIsRecording(false);
    setIsLoopPlaying(true);
    setStatusLabel("Jam loop live");
  }

  return (
    <div className="si-container max-w-5xl space-y-6 py-10 pb-16 sm:py-14 sm:pb-20">
      {/* AMP HEAD: OSCILLOSCOPE + CHANNELS + LIVE KNOBS + FX PEDALS */}
      <section className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-5 sm:p-7">
        <div className="grid items-center gap-6 lg:grid-cols-12">
          {/* Title + Channel Switcher */}
          <div className="space-y-4 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="si-h1 text-white">
                Stage <span className="si-key">amp</span>
              </h1>
              <span className="si-label rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-2.5 py-1 text-[12px] text-[#FEB400]">
                {statusLabel}
              </span>
            </div>

            {/* Clean / Crunch / Metal Amp Channels */}
            <div className="grid grid-cols-3 gap-2">
              {CHANNELS.map((ch) => {
                const active = channel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setChannel(ch.id);
                      if (ch.id === "clean" && drive > 30) setDrive(18);
                      if (ch.id === "crunch" && drive < 35) setDrive(58);
                      if (ch.id === "metal" && drive < 70) setDrive(88);
                    }}
                    className={`si-label min-h-[48px] rounded-[4px] border-2 transition-colors duration-[140ms] ${
                      active
                        ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                        : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                    }`}
                  >
                    {ch.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Real-Time Tube Oscilloscope */}
          <div className="rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-3 lg:col-span-7">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-[#D9C08A]">
              <span className="si-label text-[12px] text-[#D9C08A]">
                Live Waveform
              </span>
              <span className="si-label text-[12px] text-[#FEB400]">
                {channel} &middot; Drive {drive}% &middot; Tone {tone}%
              </span>
            </div>
            <canvas
              ref={canvasRef}
              width={560}
              height={76}
              aria-hidden="true"
              className="h-[72px] w-full rounded-[2px]"
            />
          </div>
        </div>

        {/* REAL WORKING KNOBS + STOMPBOX PEDALS */}
        <div className="mt-6 grid gap-4 border-t border-[var(--si-line)] pt-6 md:grid-cols-12">
          {/* Drive Slider */}
          <div className="rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-4 md:col-span-4">
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="rig-drive" className="si-label text-white">
                Drive
              </label>
              <span className="si-label text-[#FEB400]">{drive}%</span>
            </div>
            <input
              id="rig-drive"
              type="range"
              min={0}
              max={100}
              value={drive}
              onChange={(e) => setDrive(Number(e.target.value))}
              className="h-2.5 w-full cursor-pointer accent-[#FEB400]"
            />
            <div className="mt-1.5 flex justify-between text-[0.75rem] text-[#D9C08A]">
              <span>Clean</span>
              <span>Crunch</span>
              <span>Fuzz</span>
            </div>
          </div>

          {/* Tone Slider */}
          <div className="rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-4 md:col-span-4">
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="rig-tone" className="si-label text-white">
                Tone
              </label>
              <span className="si-label text-[#FEB400]">{tone}%</span>
            </div>
            <input
              id="rig-tone"
              type="range"
              min={0}
              max={100}
              value={tone}
              onChange={(e) => setTone(Number(e.target.value))}
              className="h-2.5 w-full cursor-pointer accent-[#FEB400]"
            />
            <div className="mt-1.5 flex justify-between text-[0.75rem] text-[#D9C08A]">
              <span>Dark</span>
              <span>Warm</span>
              <span>Bright</span>
            </div>
          </div>

          {/* FX Stompboxes */}
          <div className="grid grid-cols-2 gap-3 md:col-span-4">
            <button
              type="button"
              aria-pressed={echoOn}
              onClick={() => setEchoOn((v) => !v)}
              className={`si-label flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-[4px] border-2 p-3 transition-colors duration-[140ms] ${
                echoOn
                  ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                  : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
              }`}
            >
              <Waves className="h-5 w-5" />
              <span>Echo {echoOn ? "On" : "Off"}</span>
            </button>
            <button
              type="button"
              aria-pressed={chorusOn}
              onClick={() => setChorusOn((v) => !v)}
              className={`si-label flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-[4px] border-2 p-3 transition-colors duration-[140ms] ${
                chorusOn
                  ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                  : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
              }`}
            >
              <Sparkles className="h-5 w-5" />
              <span>Chorus {chorusOn ? "On" : "Off"}</span>
            </button>
          </div>
        </div>
      </section>

      {/* LOOP STATION & DRUM GROOVE DECK */}
      <section className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Repeat className="h-5 w-5 text-[#FEB400]" />
            <h2 className="si-h2 text-white">
              Loop <span className="si-key">station</span>
            </h2>
            <span className="si-label rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-2.5 py-1 text-[12px] text-[#D9C08A]">
              {layerCount} {layerCount === 1 ? "Layer" : "Layers"}
            </span>
          </div>

          {/* Preset 1-Tap Jam Loops */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="si-small font-semibold">Quick jam:</span>
            {PRESET_LOOP_RIFFS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => void handleLoadPreset(preset.id)}
                className="min-h-[44px] rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] px-3.5 text-[0.875rem] font-semibold text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        {/* 8-Beat Timeline Progress Bar */}
        <div className="mt-5 grid grid-cols-8 gap-1.5">
          {Array.from({ length: 8 }).map((_, beat) => {
            const running = isRecording || isLoopPlaying || drumStyle !== "off";
            const lit = running && activeBeat === beat;
            const barStart = beat % 4 === 0;
            return (
              <div
                key={beat}
                className={`h-2.5 rounded-[2px] transition-colors duration-75 ${
                  lit
                    ? isRecording
                      ? "bg-[#FF8A70]"
                      : "bg-[#FEB400]"
                    : barStart
                      ? "bg-[#8F7B52]"
                      : "bg-[#2B2316]"
                }`}
              />
            );
          })}
        </div>

        {/* Looper Transport + Drum Backing Controls */}
        <div className="mt-5 grid gap-4 lg:grid-cols-12">
          {/* Looper Pedals */}
          <div className="flex flex-wrap items-center gap-2.5 lg:col-span-7">
            <button
              type="button"
              onClick={() => void handleToggleRecord()}
              className={
                isRecording
                  ? "si-label inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[4px] border-2 border-[#FF8A70] bg-[#FF8A70] px-5 text-[#100D09]"
                  : "si-btn"
              }
            >
              <Circle
                className={`h-4 w-4 ${
                  isRecording
                    ? "fill-[#100D09] text-[#100D09]"
                    : "fill-[#100D09] text-[#100D09]"
                }`}
              />
              <span>
                {isRecording
                  ? "Stop & Loop"
                  : layerCount > 0
                    ? "Overdub"
                    : "Rec Loop"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleLoopPlay()}
              disabled={layerCount === 0 && !isLoopPlaying && drumStyle === "off"}
              className="si-btn si-btn--line"
            >
              {isLoopPlaying || drumStyle !== "off" ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>Play Loop</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleUndoLayer()}
              disabled={layerCount === 0}
              title="Undo last recorded layer"
              className="si-label inline-flex min-h-[48px] items-center gap-1.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] px-4 text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400] disabled:cursor-not-allowed disabled:border-[#2B2316] disabled:bg-[#2B2316] disabled:text-[#A89878]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              onClick={handleClearLoop}
              disabled={layerCount === 0 && !isRecording}
              title="Clear all layers"
              className="si-label inline-flex min-h-[48px] items-center gap-1.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] px-4 text-white transition-colors duration-[140ms] hover:border-[#FF8A70] hover:text-[#FF8A70] disabled:cursor-not-allowed disabled:border-[#2B2316] disabled:bg-[#2B2316] disabled:text-[#A89878]"
            >
              <Trash2 className="h-4 w-4" />
              <span>Clear</span>
            </button>
          </div>

          {/* Drum Backing + BPM */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-4 py-3 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Drum className="mr-1 h-4 w-4 text-[#FEB400]" />
              {DRUMS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={drumStyle === d.id}
                  onClick={() => void handleDrumSelect(d.id)}
                  className={`si-label min-h-[44px] rounded-[4px] border px-3 text-[12px] transition-colors duration-[140ms] ${
                    drumStyle === d.id
                      ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                      : "border-[var(--si-line-strong)] bg-[#1C160E] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="si-label text-[12px] text-[#FEB400]">
                {bpm} BPM
              </span>
              <input
                type="range"
                min={80}
                max={165}
                value={bpm}
                onChange={(e) => handleBpmChange(Number(e.target.value))}
                aria-label="Loop BPM"
                className="h-6 w-24 cursor-pointer accent-[#FEB400] sm:w-20"
              />
            </div>
          </div>
        </div>
      </section>

      {/* PLAYABLE CHORDS (KEYS 1-8) + LEAD SOLO STRINGS (KEYS A-J) */}
      <section className="space-y-6 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-5 sm:p-7">
        {/* Power Chords */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="si-h3 text-white">
              Power <span className="si-key">chords</span>
            </h2>
            <span className="si-small">Tap or press keys 1 &ndash; 8</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {CHORDS.map((chord) => {
              const hit = activePad === chord.name;
              return (
                <button
                  key={chord.name}
                  type="button"
                  onPointerDown={() => triggerChord(chord.name, chord.midi)}
                  className={`flex min-h-[84px] flex-col items-center justify-center rounded-[4px] border-2 py-4 transition-colors duration-[140ms] ${
                    hit
                      ? "border-[#FEB400] bg-[#FEB400] text-[#100D09] [box-shadow:var(--si-glow)]"
                      : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                  }`}
                >
                  <span className="si-h2 leading-none">{chord.name}</span>
                  <span
                    className={`si-label mt-2 text-[11px] ${
                      hit ? "text-[#100D09]" : "text-[#D9C08A]"
                    }`}
                  >
                    Key {chord.key}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Lead Solo Scale */}
        <div className="space-y-3 border-t border-[var(--si-line)] pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="si-h3 text-white">
              Lead solo frets{" "}
              <span className="si-key">(E minor pentatonic)</span>
            </h2>
            <span className="si-small">Tap or press A S D F G H J</span>
          </div>
          <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-7">
            {LEAD_NOTES.map((note) => {
              const hit = activePad === `Lead ${note.name}`;
              return (
                <button
                  key={note.name}
                  type="button"
                  onPointerDown={() => triggerLead(note.name, note.midi)}
                  className={`flex min-h-[72px] flex-col items-center justify-center rounded-[4px] border-2 py-3 transition-colors duration-[140ms] ${
                    hit
                      ? "border-[#FEB400] bg-[#FEB400] text-[#100D09] [box-shadow:var(--si-glow)]"
                      : "border-[var(--si-line-strong)] bg-[#100D09] text-[#FEB400] hover:border-[#FEB400]"
                  }`}
                >
                  <span className="si-h3 leading-none">{note.name}</span>
                  <span
                    className={`si-label mt-1.5 text-[11px] ${
                      hit ? "text-[#100D09]" : "text-[#D9C08A]"
                    }`}
                  >
                    {note.key}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Stage FX Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--si-line)] pt-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                pauseSiteMusicIfPlaying();
                ampRig.playShred();
                flashPad("Shred");
              }}
              className="si-btn"
            >
              <Zap className="h-4 w-4 fill-current" />
              <span>Shred</span>
            </button>

            <button
              type="button"
              onClick={() => {
                pauseSiteMusicIfPlaying();
                ampRig.playWhammyDive();
                flashPad("Whammy Dive");
              }}
              className="si-btn si-btn--line"
            >
              <Waves className="h-4 w-4" />
              <span>Whammy Dive</span>
            </button>

            <button
              type="button"
              onClick={() => {
                ampRig.playCrowdCheer();
                flashPad("Crowd Roar");
              }}
              className="si-btn si-btn--line"
            >
              <Volume2 className="h-4 w-4" />
              <span>Crowd Roar</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              aria-pressed={stageLightsOn}
              onClick={toggleStageLights}
              className={`si-label inline-flex min-h-[44px] items-center gap-2 rounded-[4px] border-2 px-4 transition-colors duration-[140ms] ${
                stageLightsOn
                  ? "border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400]"
                  : "border-[var(--si-line-strong)] bg-[#100D09] text-[#D9C08A] hover:border-[#FEB400] hover:text-white"
              }`}
            >
              <Lightbulb className="h-4 w-4" />
              <span>Lights {stageLightsOn ? "On" : "Off"}</span>
            </button>
            <button
              type="button"
              aria-pressed={lightersUp}
              onClick={toggleLightersUp}
              className={`si-label inline-flex min-h-[44px] items-center gap-2 rounded-[4px] border-2 px-4 transition-colors duration-[140ms] ${
                lightersUp
                  ? "border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400]"
                  : "border-[var(--si-line-strong)] bg-[#100D09] text-[#D9C08A] hover:border-[#FEB400] hover:text-white"
              }`}
            >
              <Flame className="h-4 w-4" />
              <span>Lighters {lightersUp ? "On" : "Off"}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
