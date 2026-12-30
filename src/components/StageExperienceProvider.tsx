"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import type { SiteSettings, SongWithBand } from "@/lib/supabase/database.types";
import { rockSynth } from "@/lib/audio/rockSynth";
import { createClient } from "@/lib/supabase/client";
import {
  buildIdentityHash,
  isValidContact,
  isValidRollNumber,
  normalizeContact,
  parseRollNumber,
} from "@/lib/utils";
import { StudentLoginModal } from "@/components/StudentLoginModal";

export type StudentSession = {
  registrationId: number | null;
  fullName: string;
  batchNumber: string;
  rollNumber: number;
  contact: string;
};

const STUDENT_SESSION_KEY = "rn2027_student_session";

type StageExperienceContextValue = {
  songs: SongWithBand[];
  settings: SiteSettings | null;
  defaultSong: SongWithBand | null;
  currentSong: SongWithBand | null;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  audioMode: "file" | "synth";
  awaitingGesture: boolean;
  backdropImage: string;
  studentSession: StudentSession | null;
  loginModalOpen: boolean;
  loginModalReason: string | null;
  setBackdropImage: (imgUrl: string | null) => void;
  setStudentSession: (session: StudentSession | null) => void;
  loginWithCredentials: (
    rawRoll: string | number,
    rawContact: string
  ) => Promise<{ ok: boolean; session?: StudentSession; error?: string }>;
  logoutStudent: () => void;
  openLoginModal: (reason?: string) => void;
  closeLoginModal: () => void;
  playSong: (song: SongWithBand) => void;
  transitionToSong: (song: SongWithBand, forceStart?: boolean) => void;
  togglePlay: () => void;
  playNext: () => void;
  playPrev: () => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  refreshDefaultFromDb: () => Promise<void>;
};

const StageExperienceContext = createContext<StageExperienceContextValue | null>(
  null
);

const DEFAULT_BACKDROP = "/images/hero-stage.jpg";

// Deterministic scattered ember field — negative animation delays place every ember
// mid-flight across the viewport from frame 0, and pure CSS keyframes avoid WebKit var() bugs.
const EMBER_PARTICLES = Array.from({ length: 24 }, (_, i) => {
  const duration = Number((8.5 + ((i * 5) % 8) * 1.1).toFixed(2));
  const phase = (i * 0.61803398875 + 0.17) % 1;
  const delay = Number((-(phase * duration)).toFixed(2));
  const left = Number((3 + ((i * 29 + 11) % 94)).toFixed(1));
  const staticTop = Number((10 + phase * 76).toFixed(1));
  const size = i % 4 === 0 ? 8 : i % 3 === 0 ? 6 : 5;
  const animName = i % 2 === 0 ? "emberFloatA" : "emberFloatB";
  const bright = i % 2 === 0;
  return { duration, delay, left, staticTop, size, animName, bright };
});

function fadeAudioElement(
  el: HTMLAudioElement,
  from: number,
  to: number,
  durationMs: number
): Promise<void> {
  return new Promise((resolve) => {
    const steps = 14;
    const stepTime = Math.max(12, Math.floor(durationMs / steps));
    let currentStep = 0;
    el.volume = Math.max(0, Math.min(1, from));
    const timer = window.setInterval(() => {
      currentStep += 1;
      const ratio = Math.min(1, currentStep / steps);
      el.volume = Math.max(0, Math.min(1, from + (to - from) * ratio));
      if (ratio >= 1) {
        window.clearInterval(timer);
        resolve();
      }
    }, stepTime);
  });
}

type Props = {
  initialSettings: SiteSettings | null;
  initialSongs: SongWithBand[];
  initialDefaultSong: SongWithBand | null;
  children: React.ReactNode;
};

export function StageExperienceProvider({
  initialSettings,
  initialSongs,
  initialDefaultSong,
  children,
}: Props) {
  const pathname = usePathname();
  const [settings, setSettings] = useState<SiteSettings | null>(initialSettings);
  const [songs, setSongs] = useState<SongWithBand[]>(initialSongs);
  const [currentSong, setCurrentSong] = useState<SongWithBand | null>(
    initialDefaultSong ?? initialSongs[0] ?? null
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolumeState] = useState(0.5);
  const [awaitingGesture, setAwaitingGesture] = useState(
    Boolean(
      initialSettings?.auto_play_default_song &&
        (initialDefaultSong ?? initialSongs[0])
    )
  );
  const [backdropImage, setBackdropImageState] = useState<string>(DEFAULT_BACKDROP);
  const [studentSession, setStudentSessionState] = useState<StudentSession | null>(
    null
  );
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginModalReason, setLoginModalReason] = useState<string | null>(null);

  // Restore saved student session from localStorage on client mount & re-sync name/batch from DB
  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        const raw = window.localStorage.getItem(STUDENT_SESSION_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<StudentSession>;
        const parsedRoll = parseRollNumber(parsed?.rollNumber);
        if (!parsed?.contact || !parsedRoll) {
          // Clear legacy sessions that predate roll-number login verification
          window.localStorage.removeItem(STUDENT_SESSION_KEY);
          return;
        }
        const normalizedContact = normalizeContact(parsed.contact);
        if (!isValidContact(normalizedContact)) {
          window.localStorage.removeItem(STUDENT_SESSION_KEY);
          return;
        }

        if (active && parsed.fullName && parsed.batchNumber) {
          setStudentSessionState({
            registrationId: parsed.registrationId ?? null,
            fullName: parsed.fullName,
            batchNumber: parsed.batchNumber,
            rollNumber: parsedRoll,
            contact: normalizedContact,
          });
        }

        const hash = await buildIdentityHash(parsedRoll, normalizedContact);
        const supabase = createClient();
        const { data } = await supabase
          .from("registration_identities")
          .select("registration_id, display_name, batch_number")
          .eq("identity_hash", hash)
          .maybeSingle();

        if (!active) return;
        if (data) {
          const fresh: StudentSession = {
            registrationId: data.registration_id,
            fullName: data.display_name,
            batchNumber: data.batch_number,
            rollNumber: parsedRoll,
            contact: normalizedContact,
          };
          setStudentSessionState(fresh);
          window.localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(fresh));
        } else {
          // Registration was removed or credentials changed
          setStudentSessionState(null);
          window.localStorage.removeItem(STUDENT_SESSION_KEY);
        }
      } catch {
        // ignore corrupt storage
      }
    };
    void restore();
    return () => {
      active = false;
    };
  }, []);

  const setStudentSession = useCallback((session: StudentSession | null) => {
    setStudentSessionState(session);
    if (typeof window !== "undefined") {
      if (session) {
        window.localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(session));
      } else {
        window.localStorage.removeItem(STUDENT_SESSION_KEY);
      }
    }
  }, []);

  const loginWithCredentials = useCallback(
    async (
      rawRoll: string | number,
      rawContact: string
    ): Promise<{ ok: boolean; session?: StudentSession; error?: string }> => {
      const parsedRoll = parseRollNumber(rawRoll);
      if (!parsedRoll || !isValidRollNumber(parsedRoll)) {
        return {
          ok: false,
          error: "Enter your numeric roll number (e.g. 1, 15, 112).",
        };
      }

      const normalized = normalizeContact(rawContact);
      if (!isValidContact(normalized)) {
        return {
          ok: false,
          error: "Enter a valid registered phone number or email.",
        };
      }

      const hash = await buildIdentityHash(parsedRoll, normalized);
      const supabase = createClient();
      const { data, error } = await supabase
        .from("registration_identities")
        .select("registration_id, display_name, batch_number")
        .eq("identity_hash", hash)
        .maybeSingle();

      if (error || !data) {
        return {
          ok: false,
          error:
            "We couldn't match this roll number with that phone or email. Check your entries or register on the Roll Call page first!",
        };
      }

      const session: StudentSession = {
        registrationId: data.registration_id,
        fullName: data.display_name,
        batchNumber: data.batch_number,
        rollNumber: parsedRoll,
        contact: normalized,
      };
      setStudentSession(session);
      return { ok: true, session };
    },
    [setStudentSession]
  );

  const logoutStudent = useCallback(() => {
    setStudentSession(null);
  }, [setStudentSession]);

  const openLoginModal = useCallback((reason?: string) => {
    setLoginModalReason(reason ?? null);
    setLoginModalOpen(true);
  }, []);

  const closeLoginModal = useCallback(() => {
    setLoginModalOpen(false);
    setLoginModalReason(null);
  }, []);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const hasUserInteractedRef = useRef(false);
  const userPausedExplicitlyRef = useRef(false);
  const isPlayingRef = useRef(false);
  const currentSongRef = useRef<SongWithBand | null>(
    initialDefaultSong ?? initialSongs[0] ?? null
  );
  const transitionNonceRef = useRef(0);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    currentSongRef.current = currentSong;
  }, [currentSong]);

  const defaultSong = useMemo(() => {
    if (!songs.length) return null;
    if (settings?.default_song_id) {
      return songs.find((s) => s.id === settings.default_song_id) ?? songs[0];
    }
    return songs[0];
  }, [songs, settings]);

  const audioMode: "file" | "synth" =
    currentSong?.audio_url && currentSong.audio_url.trim().length > 0
      ? "file"
      : "synth";

  const fadeOutCurrentAudio = useCallback(async (durationMs = 360) => {
    const tasks: Promise<void>[] = [];
    tasks.push(rockSynth.fadeOutAndStop(durationMs));
    if (audioElRef.current && !audioElRef.current.paused) {
      const el = audioElRef.current;
      tasks.push(
        fadeAudioElement(el, el.volume, 0, durationMs).then(() => {
          el.pause();
        })
      );
    }
    await Promise.all(tasks);
  }, []);

  const stopAllAudioImmediate = useCallback(() => {
    rockSynth.stopLoop();
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
  }, []);

  const startPlaybackForSong = useCallback(
    async (song: SongWithBand, effectiveVol: number, fadeMs = 520) => {
      const myNonce = ++transitionNonceRef.current;

      if (isPlayingRef.current) {
        await fadeOutCurrentAudio(340);
      } else {
        stopAllAudioImmediate();
      }

      // Abort if another track transition took over during the fade-out
      if (myNonce !== transitionNonceRef.current) return false;

      if (song.audio_url && song.audio_url.trim().length > 0) {
        if (!audioElRef.current) {
          audioElRef.current = new Audio();
          audioElRef.current.loop = true;
          audioElRef.current.preload = "auto";
        }
        audioElRef.current.src = song.audio_url.trim();
        audioElRef.current.load();
        audioElRef.current.volume = 0;
        try {
          await audioElRef.current.play();
          if (myNonce !== transitionNonceRef.current) {
            audioElRef.current.pause();
            return false;
          }
          setIsPlaying(true);
          setAwaitingGesture(false);
          void fadeAudioElement(audioElRef.current, 0, effectiveVol, fadeMs);
          return true;
        } catch {
          setIsPlaying(false);
          setAwaitingGesture(true);
          return false;
        }
      } else {
        const started = await rockSynth.startLoop(
          song.synth_preset,
          song.bpm,
          fadeMs,
          effectiveVol
        );
        if (myNonce !== transitionNonceRef.current) {
          return false;
        }
        setIsPlaying(started);
        if (started) setAwaitingGesture(false);
        return started;
      }
    },
    [fadeOutCurrentAudio, stopAllAudioImmediate]
  );

  // Clean up audio on unmount
  useEffect(() => {
    return () => {
      stopAllAudioImmediate();
    };
  }, [stopAllAudioImmediate]);

  // Keep volume synchronized
  useEffect(() => {
    const effective = isMuted ? 0 : volume;
    rockSynth.setVolume(effective);
    if (audioElRef.current && !audioElRef.current.paused) {
      audioElRef.current.volume = effective;
    }
  }, [volume, isMuted]);

  // Smoothly crossfade back to default stage backdrop + default site song when returning to general routes
  useEffect(() => {
    const isBandOrSongRoute =
      pathname.startsWith("/bands") || pathname.startsWith("/songs");
    if (!isBandOrSongRoute) {
      const t = window.setTimeout(() => {
        setBackdropImageState(DEFAULT_BACKDROP);
        if (
          defaultSong &&
          currentSongRef.current?.id !== defaultSong.id
        ) {
          setCurrentSong(defaultSong);
          if (isPlayingRef.current) {
            void startPlaybackForSong(defaultSong, isMuted ? 0 : volume, 560);
          }
        }
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [pathname, defaultSong, isMuted, volume, startPlaybackForSong]);

  // Unlock audio smoothly on first user interaction when auto_play_default_song is enabled.
  // Use `click` (not `pointerdown`) so iOS Safari unlocks WebAudio reliably and mobile button taps stay instant.
  useEffect(() => {
    if (!settings?.auto_play_default_song || !currentSong) return;

    const unlock = () => {
      if (hasUserInteractedRef.current) return;
      hasUserInteractedRef.current = true;
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
      const target = currentSongRef.current;
      if (!userPausedExplicitlyRef.current && !isPlayingRef.current && target) {
        rockSynth.unlockSync();
        void startPlaybackForSong(target, isMuted ? 0 : volume, 650);
      }
    };

    window.addEventListener("click", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });

    return () => {
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [
    settings?.auto_play_default_song,
    currentSong,
    isMuted,
    volume,
    startPlaybackForSong,
  ]);

  const setBackdropImage = useCallback((imgUrl: string | null) => {
    setBackdropImageState(imgUrl && imgUrl.trim().length > 0 ? imgUrl : DEFAULT_BACKDROP);
  }, []);

  const playSong = useCallback(
    (song: SongWithBand) => {
      hasUserInteractedRef.current = true;
      userPausedExplicitlyRef.current = false;
      setCurrentSong(song);
      void startPlaybackForSong(song, isMuted ? 0 : volume, 520);
    },
    [isMuted, volume, startPlaybackForSong]
  );

  // Used by the Bands Carousel & Band/Song pages: fades smoothly to the focused song if playing
  const transitionToSong = useCallback(
    (song: SongWithBand, forceStart = false) => {
      if (currentSongRef.current?.id === song.id && (!forceStart || isPlayingRef.current)) {
        return;
      }
      setCurrentSong(song);
      if (isPlayingRef.current || forceStart) {
        if (forceStart) {
          hasUserInteractedRef.current = true;
          userPausedExplicitlyRef.current = false;
        }
        void startPlaybackForSong(song, isMuted ? 0 : volume, 560);
      }
    },
    [isMuted, volume, startPlaybackForSong]
  );

  const togglePlay = useCallback(() => {
    hasUserInteractedRef.current = true;
    const active = currentSongRef.current;
    if (!active) return;
    if (isPlayingRef.current) {
      userPausedExplicitlyRef.current = true;
      setIsPlaying(false);
      setAwaitingGesture(false);
      void fadeOutCurrentAudio(280);
    } else {
      userPausedExplicitlyRef.current = false;
      void startPlaybackForSong(active, isMuted ? 0 : volume, 420);
    }
  }, [isMuted, volume, fadeOutCurrentAudio, startPlaybackForSong]);

  const playNext = useCallback(() => {
    if (!songs.length) return;
    const idx = currentSong ? songs.findIndex((s) => s.id === currentSong.id) : -1;
    const next = songs[(idx + 1) % songs.length];
    if (next) playSong(next);
  }, [songs, currentSong, playSong]);

  const playPrev = useCallback(() => {
    if (!songs.length) return;
    const idx = currentSong ? songs.findIndex((s) => s.id === currentSong.id) : 0;
    const prev = songs[(idx - 1 + songs.length) % songs.length];
    if (prev) playSong(prev);
  }, [songs, currentSong, playSong]);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const refreshDefaultFromDb = useCallback(async () => {
    const supabase = createClient();
    const [settingsRes, bandsRes, songsRes] = await Promise.all([
      supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
      supabase
        .from("bands")
        .select("*")
        .eq("is_visible", true)
        .order("display_order", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("songs")
        .select("*")
        .order("track_order", { ascending: true })
        .order("id", { ascending: true }),
    ]);

    if (settingsRes.data) {
      setSettings(settingsRes.data);
    }

    if (bandsRes.data && songsRes.data) {
      const bandMap = new Map(bandsRes.data.map((b) => [b.id, b]));
      const merged: SongWithBand[] = songsRes.data
        .map((s) => {
          const b = bandMap.get(s.band_id);
          if (!b) return null;
          return {
            ...s,
            band: {
              id: b.id,
              slug: b.slug,
              name: b.name,
              genre: b.genre,
              accent_color: b.accent_color,
              stage_slot: b.stage_slot,
              image_url: b.image_url,
            },
          };
        })
        .filter((s): s is SongWithBand => s !== null);

      setSongs(merged);
      const nextDefaultId = settingsRes.data?.default_song_id;
      const nextDefault =
        merged.find((s) => s.id === nextDefaultId) ?? merged[0] ?? null;
      if (nextDefault) {
        setCurrentSong(nextDefault);
        if (isPlayingRef.current) {
          void startPlaybackForSong(nextDefault, isMuted ? 0 : volume, 520);
        }
      }
    }
  }, [isMuted, volume, startPlaybackForSong]);

  const value = useMemo<StageExperienceContextValue>(
    () => ({
      songs,
      settings,
      defaultSong,
      currentSong,
      isPlaying,
      isMuted,
      volume,
      audioMode,
      awaitingGesture,
      backdropImage,
      studentSession,
      loginModalOpen,
      loginModalReason,
      setBackdropImage,
      setStudentSession,
      loginWithCredentials,
      logoutStudent,
      openLoginModal,
      closeLoginModal,
      playSong,
      transitionToSong,
      togglePlay,
      playNext,
      playPrev,
      setVolume,
      toggleMute,
      refreshDefaultFromDb,
    }),
    [
      songs,
      settings,
      defaultSong,
      currentSong,
      isPlaying,
      isMuted,
      volume,
      audioMode,
      awaitingGesture,
      backdropImage,
      studentSession,
      loginModalOpen,
      loginModalReason,
      setBackdropImage,
      setStudentSession,
      loginWithCredentials,
      logoutStudent,
      openLoginModal,
      closeLoginModal,
      playSong,
      transitionToSong,
      togglePlay,
      playNext,
      playPrev,
      setVolume,
      toggleMute,
      refreshDefaultFromDb,
    ]
  );

  return (
    <StageExperienceContext.Provider value={value}>
      {/* Global Warm Black Stage Backdrop — heavily dimmed blurred stage photo merged with Sense it light ribbon */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#100D09] [contain:strict]"
      >
        <div className="si-grain relative h-full w-full">
          {/* Heavily dimmed & blurred stage/band photo */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={backdropImage}
            src={backdropImage}
            alt=""
            className="si-duotone h-full w-full scale-110 object-cover opacity-[0.18] blur-xl transition-opacity duration-700"
          />
          {/* Deep warm-black dim layer over stage photo */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#100D09]/85 via-[#100D09]/80 to-[#100D09]/95" />
          {/* Sense it Light Ribbon gently merged into the dark room */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/backgrounds/light-ribbon-1.jpg"
            alt=""
            className="si-ribbon-drift absolute inset-0 h-full w-full object-cover opacity-[0.26] mix-blend-screen"
          />
          {/* Center vignette to keep headline & content comfortably on warm black */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 42%, rgba(16, 13, 9, 0.72) 0%, rgba(16, 13, 9, 0.38) 58%, rgba(16, 13, 9, 0.85) 100%)",
            }}
          />
        </div>
      </div>

      {/* Warm Amber Stage Spotlights Layer (always on) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] overflow-hidden [contain:strict]"
      >
        <div
          className="beam-left absolute -top-24 left-[5%] h-[76vh] w-[36vw] origin-top rounded-full blur-3xl"
          style={{
            background:
              "linear-gradient(180deg, rgba(254,180,0,0.11) 0%, rgba(254,180,0,0.02) 55%, transparent 100%)",
          }}
        />
        <div
          className="beam-right absolute -top-24 right-[5%] h-[76vh] w-[36vw] origin-top rounded-full blur-3xl"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,201,77,0.08) 0%, rgba(254,180,0,0.02) 55%, transparent 100%)",
          }}
        />
      </div>

      {/* Lighters Up Floating Warm Amber Embers (floats gently above page content at z-20, behind Navbar/Player/Modals) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20 overflow-hidden [contain:strict]"
      >
        {EMBER_PARTICLES.map((ember, i) => (
          <span
            key={i}
            className="ember-particle absolute -bottom-5 rounded-full"
            style={
              {
                left: `${ember.left}%`,
                width: `${ember.size}px`,
                height: `${ember.size}px`,
                background: ember.bright
                  ? "radial-gradient(circle, #FFF0C8 0%, #FEB400 65%, transparent 100%)"
                  : "radial-gradient(circle, #FFC94D 0%, #D99A00 65%, transparent 100%)",
                boxShadow: "0 0 14px 3px rgba(254, 180, 0, 0.72)",
                animationName: ember.animName,
                animationDuration: `${ember.duration}s`,
                animationDelay: `${ember.delay}s`,
                animationTimingFunction: "linear",
                animationIterationCount: "infinite",
                animationFillMode: "both",
                "--ember-static-top": `${ember.staticTop}%`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="relative flex min-h-dvh flex-col">
        {children}
      </div>
      <StudentLoginModal />
    </StageExperienceContext.Provider>
  );
}

export function useStageExperience() {
  const ctx = useContext(StageExperienceContext);
  if (!ctx) {
    throw new Error("useStageExperience must be used inside StageExperienceProvider");
  }
  return ctx;
}
