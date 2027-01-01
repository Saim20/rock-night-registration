"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Disc3,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  LogOut,
  Mic2,
  Music,
  Play,
  Plus,
  Radio,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  Band,
  BandMember,
  PlaylistSubmission,
  Registration,
  SiteSettings,
  Song,
  SongWithBand,
  StudentSongRequest,
} from "@/lib/supabase/database.types";
import { SYNTH_PRESET_OPTIONS } from "@/lib/audio/rockSynth";
import { slugify } from "@/lib/utils";
import { useStageExperience } from "@/components/StageExperienceProvider";
import { FacebookIcon } from "@/components/Icons";

type AdminTab = "stage" | "attendees" | "bands" | "requests" | "playlist";
type PlusOneFilter = "ALL" | "YES" | "NO" | "EMPTY";

type InitialAdminData = {
  settings: SiteSettings | null;
  bands: Band[];
  songs: Song[];
  registrations: Registration[];
  playlist: PlaylistSubmission[];
  studentRequests: StudentSongRequest[];
};

type BandDraft = {
  name: string;
  tagline: string;
  genre: string;
  origin: string;
  stage_slot: string;
  accent_color: string;
  bio: string;
  image_url: string;
  membersText: string;
};

// Format deterministically in Asia/Dhaka (+06:00) so SSR and client never mismatch
function formatDateLocalInput(isoDate?: string | null): string {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

function formatDhakaDateTime(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  }).format(d);
}

function buildBandDraft(band: Band | undefined): BandDraft | null {
  if (!band) return null;
  const members = Array.isArray(band.members)
    ? (band.members as unknown as BandMember[])
    : [];
  return {
    name: band.name,
    tagline: band.tagline,
    genre: band.genre,
    origin: band.origin,
    stage_slot: band.stage_slot,
    accent_color: band.accent_color,
    bio: band.bio,
    image_url: band.image_url ?? "",
    membersText: members
      .map((m) => [m.name, m.role, m.note ?? ""].filter(Boolean).join(" | "))
      .join("\n"),
  };
}

type Props = {
  initialSignedInEmail: string | null;
  initialIsAdmin: boolean;
  initialData: InitialAdminData | null;
};

export function AdminDashboard({
  initialSignedInEmail,
  initialIsAdmin,
  initialData,
}: Props) {
  const { playSong, refreshDefaultFromDb, currentSong, isPlaying, togglePlay } =
    useStageExperience();

  const [signedInEmail, setSignedInEmail] = useState<string | null>(
    initialSignedInEmail
  );
  const [isAdmin, setIsAdmin] = useState<boolean>(initialIsAdmin);

  // Login form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Active dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>("stage");
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const [settings, setSettings] = useState<SiteSettings | null>(
    initialData?.settings ?? null
  );
  const [bands, setBands] = useState<Band[]>(initialData?.bands ?? []);
  const [songs, setSongs] = useState<Song[]>(initialData?.songs ?? []);
  const [registrations, setRegistrations] = useState<Registration[]>(
    initialData?.registrations ?? []
  );
  const [playlist, setPlaylist] = useState<PlaylistSubmission[]>(
    initialData?.playlist ?? []
  );
  const [studentRequests, setStudentRequests] = useState<StudentSongRequest[]>(
    initialData?.studentRequests ?? []
  );

  // Event settings form
  const [eventName, setEventName] = useState(
    initialData?.settings?.event_name ?? ""
  );
  const [eventSubtitle, setEventSubtitle] = useState(
    initialData?.settings?.event_subtitle ?? ""
  );
  const [eventDateLocal, setEventDateLocal] = useState(
    formatDateLocalInput(initialData?.settings?.event_date)
  );
  const [venue, setVenue] = useState(initialData?.settings?.venue ?? "");
  const [venueMapUrl, setVenueMapUrl] = useState(
    initialData?.settings?.venue_map_url ?? ""
  );
  const [fbGroupName, setFbGroupName] = useState(
    initialData?.settings?.facebook_group_name ?? ""
  );
  const [fbGroupUrl, setFbGroupUrl] = useState(
    initialData?.settings?.facebook_group_url ?? ""
  );
  const [autoPlayDefault, setAutoPlayDefault] = useState(
    initialData?.settings?.auto_play_default_song ?? true
  );

  // Password change state
  const [newPassword, setNewPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  // Attendees search/filter
  const [searchQuery, setSearchQuery] = useState("");
  const [batchFilter, setBatchFilter] = useState("ALL");
  const [onlyPendingFb, setOnlyPendingFb] = useState(false);
  const [plusOneFilter, setPlusOneFilter] = useState<PlusOneFilter>("ALL");

  // Band & song editor state
  const [selectedBandId, setSelectedBandId] = useState<number | null>(
    initialData?.bands[0]?.id ?? null
  );
  const [bandDraft, setBandDraft] = useState<BandDraft | null>(() =>
    buildBandDraft(initialData?.bands[0])
  );

  const [editingSongId, setEditingSongId] = useState<number | "new" | null>(null);
  const [songDraft, setSongDraft] = useState({
    title: "",
    slug: "",
    album: "Single",
    release_year: 2027,
    duration_label: "3:45",
    bpm: 128,
    musical_key: "E minor",
    synth_preset: "midnight_shred",
    audio_url: "",
    external_link: "",
    story: "",
    lyrics: "",
    track_order: 1,
  });
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadingSongId, setUploadingSongId] = useState<number | null>(null);
  const [copiedPlaylist, setCopiedPlaylist] = useState(false);
  const [showNewBandForm, setShowNewBandForm] = useState(false);
  const [confirmDeleteBandId, setConfirmDeleteBandId] = useState<number | null>(
    null
  );
  const [confirmDeleteRegId, setConfirmDeleteRegId] = useState<number | null>(
    null
  );
  const [confirmDeleteSongId, setConfirmDeleteSongId] = useState<number | null>(
    null
  );
  const [newBandDraft, setNewBandDraft] = useState({
    name: "",
    slug: "",
    tagline: "",
    genre: "Alt-Rock",
    origin: "Dhaka, Bangladesh",
    stage_slot: "9:00 PM",
    accent_color: "#FEB400",
    bio: "",
    image_url: "",
    is_visible: true,
  });

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadAllAdminData = useCallback(async () => {
    setLoadingData(true);
    try {
      const supabase = createClient();
      const [settingsRes, bandsRes, songsRes, regsRes, plRes, studentReqRes] =
        await Promise.all([
          supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
          supabase
            .from("bands")
            .select("*")
            .order("display_order", { ascending: true })
            .order("id", { ascending: true }),
          supabase
            .from("songs")
            .select("*")
            .order("band_id", { ascending: true })
            .order("track_order", { ascending: true }),
          supabase
            .from("registrations")
            .select("*")
            .order("created_at", { ascending: false }),
          supabase
            .from("playlist_submissions")
            .select("*")
            .order("created_at", { ascending: false }),
          supabase
            .from("student_song_requests")
            .select("*")
            .order("upvotes", { ascending: false })
            .order("created_at", { ascending: false }),
        ]);

      if (regsRes.error) {
        setIsAdmin(false);
        setLoadingData(false);
        return;
      }

      setIsAdmin(true);
      if (settingsRes.data) {
        const s = settingsRes.data;
        setSettings(s);
        setEventName(s.event_name);
        setEventSubtitle(s.event_subtitle);
        setEventDateLocal(formatDateLocalInput(s.event_date));
        setVenue(s.venue);
        setVenueMapUrl(s.venue_map_url ?? "");
        setFbGroupName(s.facebook_group_name);
        setFbGroupUrl(s.facebook_group_url);
        setAutoPlayDefault(s.auto_play_default_song);
      }

      const loadedBands = bandsRes.data ?? [];
      setBands(loadedBands);
      setSongs(songsRes.data ?? []);
      setRegistrations(regsRes.data ?? []);
      setPlaylist(plRes.data ?? []);
      setStudentRequests(studentReqRes.data ?? []);

      const activeBand =
        loadedBands.find((b) => b.id === selectedBandId) ?? loadedBands[0];
      if (activeBand) {
        setSelectedBandId(activeBand.id);
        setBandDraft(buildBandDraft(activeBand));
      }
    } finally {
      setLoadingData(false);
    }
  }, [selectedBandId]);

  function handleSelectBand(band: Band) {
    setSelectedBandId(band.id);
    setBandDraft(buildBandDraft(band));
    setEditingSongId(null);
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setAuthError(error.message);
        setAuthLoading(false);
        return;
      }

      const { error: adminCheckErr } = await supabase
        .from("registrations")
        .select("id")
        .limit(1);

      if (adminCheckErr) {
        await supabase.auth.signOut();
        setAuthError(
          "Signed in, but this account is not on the Rock Night 2027 admin allowlist."
        );
        setAuthLoading(false);
        return;
      }

      setSignedInEmail(data.user?.email ?? email.trim());
      setIsAdmin(true);
      setPassword("");
      await loadAllAdminData();
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setSignedInEmail(null);
    setIsAdmin(false);
  }

  async function handleSetDefaultSong(songId: number) {
    const supabase = createClient();
    const { error } = await supabase
      .from("site_settings")
      .update({ default_song_id: songId })
      .eq("id", 1);

    if (error) {
      showToast("err", `Failed to update default song: ${error.message}`);
      return;
    }

    setSettings((prev) => (prev ? { ...prev, default_song_id: songId } : prev));
    await refreshDefaultFromDb();
    const chosen = songs.find((s) => s.id === songId);
    showToast(
      "ok",
      `Default stage track switched to "${chosen?.title ?? "selected song"}".`
    );
  }

  async function handleSaveEventSettings(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const parsedDhaka = eventDateLocal
      ? new Date(`${eventDateLocal}:00+06:00`)
      : null;
    const isoDate =
      parsedDhaka && !Number.isNaN(parsedDhaka.getTime())
        ? parsedDhaka.toISOString()
        : settings?.event_date;

    const { error } = await supabase
      .from("site_settings")
      .update({
        event_name: eventName.trim(),
        event_subtitle: eventSubtitle.trim(),
        event_date: isoDate,
        venue: venue.trim(),
        venue_map_url: venueMapUrl.trim() || null,
        facebook_group_name: fbGroupName.trim(),
        facebook_group_url: fbGroupUrl.trim(),
        auto_play_default_song: autoPlayDefault,
      })
      .eq("id", 1);

    if (error) {
      showToast("err", `Could not save settings: ${error.message}`);
      return;
    }

    await refreshDefaultFromDb();
    await loadAllAdminData();
    showToast("ok", "Event settings and Facebook Group link saved.");
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast("err", "Password should be at least 8 characters.");
      return;
    }
    setPwSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        showToast("err", error.message);
      } else {
        setNewPassword("");
        showToast("ok", "Admin password updated.");
      }
    } finally {
      setPwSaving(false);
    }
  }

  async function handleToggleFbAdded(reg: Registration) {
    const nextVal = !reg.added_to_fb_group;
    setRegistrations((prev) =>
      prev.map((r) =>
        r.id === reg.id ? { ...r, added_to_fb_group: nextVal } : r
      )
    );
    const supabase = createClient();
    const { error } = await supabase
      .from("registrations")
      .update({ added_to_fb_group: nextVal })
      .eq("id", reg.id);

    if (error) {
      showToast("err", "Could not update Facebook invite status.");
      await loadAllAdminData();
    }
  }

  async function handleCyclePlusOne(reg: Registration) {
    const nextVal: boolean | null =
      reg.bringing_plus_one === null
        ? true
        : reg.bringing_plus_one === true
          ? false
          : null;

    setRegistrations((prev) =>
      prev.map((r) =>
        r.id === reg.id ? { ...r, bringing_plus_one: nextVal } : r
      )
    );

    const supabase = createClient();
    const { error } = await supabase
      .from("registrations")
      .update({ bringing_plus_one: nextVal })
      .eq("id", reg.id);

    if (error) {
      showToast("err", "Could not update +1 status.");
      await loadAllAdminData();
    }
  }

  async function handleDeleteRegistration(id: number) {
    const supabase = createClient();
    const { error } = await supabase.from("registrations").delete().eq("id", id);
    if (error) {
      showToast("err", error.message);
      return;
    }
    setConfirmDeleteRegId(null);
    setRegistrations((prev) => prev.filter((r) => r.id !== id));
    showToast("ok", "Registration removed and batch roll call updated.");
  }

  function handleExportCsv(rowsToExport: Registration[]) {
    const headers = [
      "Name",
      "Email/Phone",
      "IBA Batch",
      "Roll Number",
      "Bringing +1",
      "Facebook Profile",
      "Added to FB Group",
      "Registered At",
    ];
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = rowsToExport.map((r) =>
      [
        r.full_name,
        r.contact,
        r.batch_number,
        r.roll_number !== null ? String(r.roll_number) : "",
        r.bringing_plus_one === true
          ? "Yes"
          : r.bringing_plus_one === false
            ? "No"
            : "",
        r.facebook_url,
        r.added_to_fb_group ? "Yes" : "No",
        new Date(r.created_at).toLocaleString(),
      ]
        .map(escapeCell)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "iba-rock-night-2027-attendees.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleToggleBandVisibility(band: Band) {
    const nextVisible = !band.is_visible;
    setBands((prev) =>
      prev.map((b) =>
        b.id === band.id ? { ...b, is_visible: nextVisible } : b
      )
    );
    const supabase = createClient();
    const { error } = await supabase
      .from("bands")
      .update({ is_visible: nextVisible })
      .eq("id", band.id);

    if (error) {
      showToast("err", `Could not update band visibility: ${error.message}`);
      await loadAllAdminData();
      return;
    }

    await refreshDefaultFromDb();
    showToast(
      "ok",
      nextVisible
        ? `"${band.name}" is now shown on the website.`
        : `"${band.name}" is now hidden from the website.`
    );
  }

  async function handleMoveBand(bandId: number, direction: "up" | "down") {
    const idx = bands.findIndex((b) => b.id === bandId);
    if (idx === -1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= bands.length) return;

    const current = bands[idx];
    const target = bands[swapIdx];

    const supabase = createClient();
    await Promise.all([
      supabase
        .from("bands")
        .update({ display_order: swapIdx + 1 })
        .eq("id", current.id),
      supabase
        .from("bands")
        .update({ display_order: idx + 1 })
        .eq("id", target.id),
    ]);

    await loadAllAdminData();
    await refreshDefaultFromDb();
    showToast("ok", `Reordered "${current.name}".`);
  }

  async function handleCreateBand(e: React.FormEvent) {
    e.preventDefault();
    const computedSlug = slugify(newBandDraft.slug || newBandDraft.name);
    if (!computedSlug) {
      showToast("err", "Enter a valid band name.");
      return;
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from("bands")
      .insert({
        name: newBandDraft.name.trim(),
        slug: computedSlug,
        tagline: newBandDraft.tagline.trim() || "Live at Rock Night 2027",
        genre: newBandDraft.genre.trim() || "Rock",
        origin: newBandDraft.origin.trim() || "Dhaka, Bangladesh",
        stage_slot: newBandDraft.stage_slot.trim() || "9:00 PM",
        accent_color: newBandDraft.accent_color,
        bio:
          newBandDraft.bio.trim().length >= 10
            ? newBandDraft.bio.trim()
            : `${newBandDraft.name.trim()} performing live at IBA Rock Night 2027, University of Dhaka.`,
        image_url: newBandDraft.image_url.trim() || null,
        is_visible: newBandDraft.is_visible,
        display_order: bands.length + 1,
        members: [],
        social_links: {},
      })
      .select()
      .single();

    if (error) {
      showToast("err", `Could not add band: ${error.message}`);
      return;
    }

    setShowNewBandForm(false);
    setNewBandDraft({
      name: "",
      slug: "",
      tagline: "",
      genre: "Alt-Rock",
      origin: "Dhaka, Bangladesh",
      stage_slot: "9:00 PM",
      accent_color: "#FEB400",
      bio: "",
      image_url: "",
      is_visible: true,
    });
    if (data) {
      setSelectedBandId(data.id);
      setBandDraft(buildBandDraft(data));
    }
    await loadAllAdminData();
    await refreshDefaultFromDb();
    showToast("ok", `Added band "${newBandDraft.name.trim()}".`);
  }

  async function handleDeleteBand(band: Band) {
    const supabase = createClient();
    const { error } = await supabase.from("bands").delete().eq("id", band.id);
    if (error) {
      showToast("err", `Could not delete band: ${error.message}`);
      return;
    }
    setConfirmDeleteBandId(null);
    if (selectedBandId === band.id) {
      setSelectedBandId(null);
      setBandDraft(null);
    }
    await loadAllAdminData();
    await refreshDefaultFromDb();
    showToast("ok", `Removed "${band.name}" and its songs.`);
  }

  async function handleSaveBand(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBandId || !bandDraft) return;

    const parsedMembers: BandMember[] = bandDraft.membersText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name = "", role = "Musician", note = ""] = line
          .split("|")
          .map((s) => s.trim());
        return { name, role, ...(note ? { note } : {}) };
      });

    const supabase = createClient();
    const { error } = await supabase
      .from("bands")
      .update({
        name: bandDraft.name.trim(),
        tagline: bandDraft.tagline.trim(),
        genre: bandDraft.genre.trim(),
        origin: bandDraft.origin.trim(),
        stage_slot: bandDraft.stage_slot.trim(),
        accent_color: bandDraft.accent_color,
        bio: bandDraft.bio.trim(),
        image_url: bandDraft.image_url.trim() || null,
        members: parsedMembers,
      })
      .eq("id", selectedBandId);

    if (error) {
      showToast("err", `Could not update band: ${error.message}`);
      return;
    }

    await loadAllAdminData();
    await refreshDefaultFromDb();
    showToast("ok", `Updated "${bandDraft.name}" artist info.`);
  }

  async function handleUploadToBandMedia(
    file: File,
    folder: "images" | "audio"
  ): Promise<string | null> {
    setUploadingMedia(true);
    try {
      const supabase = createClient();
      const ext =
        file.name.split(".").pop()?.toLowerCase() ||
        (folder === "audio" ? "mp3" : "png");
      const safeBase = slugify(file.name.replace(/\.[^.]+$/, "")) || "track";
      const filePath = `${folder}/${Date.now()}-${safeBase}.${ext}`;

      const fallbackMime =
        folder === "audio"
          ? ext === "wav"
            ? "audio/wav"
            : ext === "ogg"
              ? "audio/ogg"
              : ext === "m4a"
                ? "audio/mp4"
                : ext === "flac"
                  ? "audio/flac"
                  : "audio/mpeg"
          : "image/jpeg";

      const { error } = await supabase.storage
        .from("band-media")
        .upload(filePath, file, {
          upsert: true,
          contentType: file.type || fallbackMime,
          cacheControl: "3600",
        });

      if (error) {
        showToast("err", `Upload failed: ${error.message}`);
        return null;
      }

      const { data } = supabase.storage
        .from("band-media")
        .getPublicUrl(filePath);
      showToast("ok", `Uploaded "${file.name}" to Supabase Storage.`);
      return data.publicUrl;
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handleQuickUploadSongAudio(song: Song, file: File) {
    setUploadingSongId(song.id);
    try {
      const publicUrl = await handleUploadToBandMedia(file, "audio");
      if (!publicUrl) return;

      const supabase = createClient();
      const { error } = await supabase
        .from("songs")
        .update({ audio_url: publicUrl })
        .eq("id", song.id);

      if (error) {
        showToast(
          "err",
          `Uploaded file, but failed linking song: ${error.message}`
        );
        return;
      }

      if (editingSongId === song.id) {
        setSongDraft((prev) => ({ ...prev, audio_url: publicUrl }));
      }
      await loadAllAdminData();
      await refreshDefaultFromDb();
      showToast(
        "ok",
        `"${song.title}" now plays your uploaded audio across the site.`
      );
    } finally {
      setUploadingSongId(null);
    }
  }

  function startEditSong(song: Song) {
    setEditingSongId(song.id);
    setSongDraft({
      title: song.title,
      slug: song.slug,
      album: song.album,
      release_year: song.release_year,
      duration_label: song.duration_label,
      bpm: song.bpm,
      musical_key: song.musical_key,
      synth_preset: song.synth_preset,
      audio_url: song.audio_url ?? "",
      external_link: song.external_link ?? "",
      story: song.story,
      lyrics: song.lyrics,
      track_order: song.track_order,
    });
  }

  function startNewSong() {
    if (!selectedBandId) return;
    const bandSongCount = songs.filter(
      (s) => s.band_id === selectedBandId
    ).length;
    setEditingSongId("new");
    setSongDraft({
      title: "",
      slug: "",
      album: "Single",
      release_year: 2027,
      duration_label: "3:45",
      bpm: 128,
      musical_key: "E minor",
      synth_preset: "du_anthem",
      audio_url: "",
      external_link: "",
      story: "",
      lyrics: "",
      track_order: bandSongCount + 1,
    });
  }

  async function handleSaveSong(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBandId || !editingSongId) return;
    const computedSlug = slugify(songDraft.slug || songDraft.title);
    if (!computedSlug) {
      showToast("err", "Please enter a valid song title.");
      return;
    }

    const payload = {
      band_id: selectedBandId,
      title: songDraft.title.trim(),
      slug: computedSlug,
      album: songDraft.album.trim() || "Single",
      release_year: Number(songDraft.release_year) || 2027,
      duration_label: songDraft.duration_label.trim() || "3:45",
      bpm: Number(songDraft.bpm) || 124,
      musical_key: songDraft.musical_key.trim() || "E minor",
      synth_preset: songDraft.synth_preset,
      audio_url: songDraft.audio_url.trim() || null,
      external_link: songDraft.external_link.trim() || null,
      story: songDraft.story.trim(),
      lyrics: songDraft.lyrics.trim(),
      track_order: Number(songDraft.track_order) || 1,
    };

    const supabase = createClient();
    const res =
      editingSongId === "new"
        ? await supabase.from("songs").insert(payload)
        : await supabase.from("songs").update(payload).eq("id", editingSongId);

    if (res.error) {
      showToast("err", `Could not save song: ${res.error.message}`);
      return;
    }

    setEditingSongId(null);
    await loadAllAdminData();
    await refreshDefaultFromDb();
    showToast("ok", `Saved song "${payload.title}".`);
  }

  async function handleDeleteSong(songId: number) {
    const supabase = createClient();
    const { error } = await supabase.from("songs").delete().eq("id", songId);
    if (error) {
      showToast("err", error.message);
      return;
    }
    setConfirmDeleteSongId(null);
    await loadAllAdminData();
    await refreshDefaultFromDb();
    showToast("ok", "Song deleted.");
  }

  async function handleTogglePlaylistApproval(item: PlaylistSubmission) {
    const next = !item.is_approved;
    setPlaylist((prev) =>
      prev.map((p) => (p.id === item.id ? { ...p, is_approved: next } : p))
    );
    const supabase = createClient();
    const { error } = await supabase
      .from("playlist_submissions")
      .update({ is_approved: next })
      .eq("id", item.id);
    if (error) {
      showToast("err", `Could not update playlist visibility: ${error.message}`);
      await loadAllAdminData();
      return;
    }
    showToast(
      "ok",
      next
        ? `"${item.song_title}" is now visible on the playlist.`
        : `"${item.song_title}" is now hidden from the playlist.`
    );
  }

  async function handleDeletePlaylistItem(id: number) {
    const supabase = createClient();
    const { error } = await supabase
      .from("playlist_submissions")
      .delete()
      .eq("id", id);
    if (error) {
      showToast("err", `Could not remove playlist entry: ${error.message}`);
      return;
    }
    setPlaylist((prev) => prev.filter((p) => p.id !== id));
    showToast("ok", "Playlist entry removed.");
  }

  async function handleDeleteStudentRequest(id: number) {
    const supabase = createClient();
    const { error } = await supabase
      .from("student_song_requests")
      .delete()
      .eq("id", id);
    if (error) {
      showToast("err", `Could not remove song request: ${error.message}`);
      return;
    }
    setStudentRequests((prev) => prev.filter((r) => r.id !== id));
    showToast("ok", "Student song request removed.");
  }

  async function handleCopyPlaylist() {
    const approved = playlist.filter((p) => p.is_approved);
    if (approved.length === 0) {
      showToast("err", "No approved tracks to copy yet.");
      return;
    }
    const text = approved
      .map(
        (p, i) =>
          `${i + 1}. ${p.song_title} — ${p.artist_name} (${p.submitter_name}, ${p.batch_number})${
            p.song_link ? ` | ${p.song_link}` : ""
          }`
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPlaylist(true);
      window.setTimeout(() => setCopiedPlaylist(false), 2000);
    } catch {
      showToast("err", "Clipboard access blocked by browser.");
    }
  }

  const bandMap = useMemo(() => new Map(bands.map((b) => [b.id, b])), [bands]);

  const songsWithBand: SongWithBand[] = useMemo(() => {
    return songs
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
      .filter((x): x is SongWithBand => x !== null);
  }, [songs, bandMap]);

  const uniqueBatches = useMemo(() => {
    const set = new Set(registrations.map((r) => r.batch_number));
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );
  }, [registrations]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((r) => {
      if (batchFilter !== "ALL" && r.batch_number !== batchFilter) return false;
      if (onlyPendingFb && r.added_to_fb_group) return false;
      if (plusOneFilter === "YES" && r.bringing_plus_one !== true) return false;
      if (plusOneFilter === "NO" && r.bringing_plus_one !== false) return false;
      if (plusOneFilter === "EMPTY" && r.bringing_plus_one !== null)
        return false;
      if (!q) return true;
      return (
        r.full_name.toLowerCase().includes(q) ||
        r.contact.toLowerCase().includes(q) ||
        r.batch_number.toLowerCase().includes(q) ||
        (r.roll_number !== null && String(r.roll_number).includes(q)) ||
        r.facebook_url.toLowerCase().includes(q)
      );
    });
  }, [registrations, searchQuery, batchFilter, onlyPendingFb, plusOneFilter]);

  // SIGN-IN SCREEN
  if (!signedInEmail || !isAdmin) {
    return (
      <div className="si-container flex flex-1 items-center justify-center py-16">
        <div className="w-full max-w-md rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6 sm:p-8">
          <span className="si-label inline-flex items-center gap-2 text-[#FEB400]">
            <ShieldCheck className="h-4 w-4" />
            <span>Organizer Access Only</span>
          </span>
          <h1 className="si-h2 mt-3 text-white">
            Rock Night <span className="si-key">control room</span>
          </h1>
          <p className="si-small mt-2">
            Sign in with your IBA organizer account to set the default stage
            song, update bands and song pages, and invite registrants to the
            private Facebook group.
          </p>

          <form onSubmit={handleSignIn} className="mt-6 space-y-4">
            <div className="si-field">
              <label htmlFor="admin-email">Admin email</label>
              <input
                id="admin-email"
                type="email"
                required
                placeholder="Enter organizer email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="si-input"
              />
            </div>

            <div className="si-field">
              <label htmlFor="admin-password">Password</label>
              <input
                id="admin-password"
                type="password"
                required
                placeholder="Enter organizer password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="si-input"
              />
            </div>

            {authError && (
              <div role="alert" className="si-error-box flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Error: {authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              aria-busy={authLoading}
              className="si-btn w-full"
            >
              {authLoading ? "Verifying" : "Enter Admin Panel"}
            </button>
          </form>

          <div className="mt-6 border-t border-[var(--si-line)] pt-4 text-[0.875rem] text-[#D9C08A]">
            Students checking in for Rock Night do not need an account.{" "}
            <Link href="/roll-call" className="si-link font-semibold">
              Go to Register
            </Link>
            .
          </div>
        </div>
      </div>
    );
  }

  const selectedBand = bands.find((b) => b.id === selectedBandId) ?? null;
  const selectedBandSongs = songs.filter((s) => s.band_id === selectedBandId);
  const pendingFbCount = registrations.filter((r) => !r.added_to_fb_group).length;
  const plusOneYesCount = registrations.filter(
    (r) => r.bringing_plus_one === true
  ).length;
  const plusOneNoCount = registrations.filter(
    (r) => r.bringing_plus_one === false
  ).length;
  const plusOneEmptyCount = registrations.filter(
    (r) => r.bringing_plus_one === null
  ).length;
  const estimatedTotalGuests = registrations.length + plusOneYesCount;
  const filteredPlusOneYesCount = filteredRegistrations.filter(
    (r) => r.bringing_plus_one === true
  ).length;
  const hasActiveAttendeeFilters =
    Boolean(searchQuery.trim()) ||
    batchFilter !== "ALL" ||
    onlyPendingFb ||
    plusOneFilter !== "ALL";

  return (
    <div className="si-container space-y-6 py-6 pb-12 sm:space-y-8 sm:py-14 sm:pb-20">
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--si-line)] pb-6 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-[4px] border border-[#7ED99A]/40 bg-[#102317] px-3 py-1 text-[0.875rem] font-semibold text-[#7ED99A]">
            <ShieldCheck className="h-4 w-4" />
            <span>Signed in as {signedInEmail}</span>
          </div>
          <h1 className="si-h1 text-white">
            Admin <span className="si-key">control room</span>
          </h1>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="si-btn si-btn--line self-start sm:self-auto"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </header>

      {/* Live Toast */}
      {toast && (
        <div
          role="alert"
          className={
            toast.type === "ok"
              ? "si-success-box flex items-center gap-2.5"
              : "si-error-box flex items-center gap-2.5"
          }
        >
          {toast.type === "ok" ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#7ED99A]" />
          ) : (
            <AlertCircle className="h-5 w-5 shrink-0" />
          )}
          <span>
            {toast.type === "ok" ? (
              <>
                <strong className="font-bold text-[#7ED99A]">Saved.</strong>{" "}
                {toast.text}
              </>
            ) : (
              <>Error: {toast.text}</>
            )}
          </span>
        </div>
      )}

      {/* KPI Row — clickable quick-jump cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => {
            setActiveTab("attendees");
            setPlusOneFilter("ALL");
            setOnlyPendingFb(false);
          }}
          className="cursor-pointer rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 text-left transition-colors duration-[140ms] hover:border-[#FEB400] sm:p-5"
        >
          <div className="si-label text-[12px] text-[#D9C08A]">Total RSVPs</div>
          <div className="si-h1 si-num mt-2 text-white">
            {registrations.length}
          </div>
          <div className="si-small mt-1 text-[0.75rem]">
            {estimatedTotalGuests} incl. +1s
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("attendees");
            setPlusOneFilter("YES");
            setOnlyPendingFb(false);
          }}
          className="cursor-pointer rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-4 text-left transition-colors duration-[140ms] hover:bg-[#FEB400]/10 sm:p-5"
        >
          <div className="si-label text-[12px] text-[#FEB400]">Bringing +1</div>
          <div className="si-h1 si-num mt-2 text-[#FEB400]">
            {plusOneYesCount}
          </div>
          <div className="si-small mt-1 text-[0.75rem]">
            {plusOneNoCount} no &middot; {plusOneEmptyCount} unset
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("attendees");
            setOnlyPendingFb(true);
            setPlusOneFilter("ALL");
          }}
          className="cursor-pointer rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 text-left transition-colors duration-[140ms] hover:border-[#FEB400] sm:p-5"
        >
          <div className="si-label text-[12px] text-[#D9C08A]">
            Pending FB Add
          </div>
          <div className="si-h1 si-num mt-2 text-[#FEB400]">
            {pendingFbCount}
          </div>
          <div className="si-small mt-1 text-[0.75rem]">
            Click to filter pending
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("bands")}
          className="cursor-pointer rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 text-left transition-colors duration-[140ms] hover:border-[#FEB400] sm:p-5"
        >
          <div className="si-label text-[12px] text-[#D9C08A]">
            Bands / Songs
          </div>
          <div className="si-h1 si-num mt-2 text-white">
            {bands.length} / {songs.length}
          </div>
          <div className="si-small mt-1 text-[0.75rem]">Manage lineup</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("playlist")}
          className="col-span-2 cursor-pointer rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 text-left transition-colors duration-[140ms] hover:border-[#FEB400] md:col-span-1 sm:p-5"
        >
          <div className="si-label text-[12px] text-[#D9C08A]">
            Playlist Picks
          </div>
          <div className="si-h1 si-num mt-2 text-white">{playlist.length}</div>
          <div className="si-small mt-1 text-[0.75rem]">View memory wall</div>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="si-no-scrollbar flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {(
          [
            { id: "stage", label: "Default Song & Event", icon: Radio },
            {
              id: "attendees",
              label: `Attendees (${registrations.length})`,
              icon: Users,
            },
            {
              id: "bands",
              label: `Bands & Songs (${bands.filter((b) => b.is_visible).length}/${bands.length})`,
              icon: Mic2,
            },
            {
              id: "requests",
              label: `Student Stage (${studentRequests.length})`,
              icon: Sparkles,
            },
            {
              id: "playlist",
              label: `Playlist (${playlist.length})`,
              icon: Disc3,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[4px] border-2 px-3.5 text-[0.875rem] font-semibold transition-colors duration-[140ms] sm:px-4 sm:text-[0.9375rem] ${
                active
                  ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                  : "border-[var(--si-line-strong)] bg-[#1C160E] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loadingData && (
        <div className="si-small">Syncing live data from Supabase...</div>
      )}

      {/* TAB 1: DEFAULT SONG & EVENT SETTINGS */}
      {activeTab === "stage" && (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Default Song Selector */}
          <section className="space-y-5 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6 lg:col-span-7">
            <div>
              <h2 className="si-h2 flex items-center gap-2.5 text-white">
                <Radio className="h-5 w-5 text-[#FEB400]" />
                <span>
                  Default <span className="si-key">site song</span>
                </span>
              </h2>
              <p className="si-small mt-1.5">
                Pick which song from the performing bands loads as the default
                track for visitors.
              </p>
            </div>

            <div className="space-y-6 pt-1">
              {bands.map((band) => {
                const bandTracks = songsWithBand.filter(
                  (s) => s.band_id === band.id
                );
                return (
                  <div key={band.id} className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-[var(--si-line)] pb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="si-label text-[#FEB400]">
                          {band.name}
                        </span>
                        {!band.is_visible && (
                          <span className="rounded-[4px] bg-[#2B2316] px-2 py-0.5 text-[0.75rem] font-semibold text-[#D9C08A]">
                            Hidden
                          </span>
                        )}
                      </div>
                      <span className="si-small text-[0.8125rem]">
                        {band.stage_slot}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {bandTracks.map((song) => {
                        const isDefault = settings?.default_song_id === song.id;
                        const isCurrentlyPlaying =
                          currentSong?.id === song.id && isPlaying;
                        const isUploadingThis = uploadingSongId === song.id;
                        return (
                          <div
                            key={song.id}
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-[4px] border p-3.5 transition-colors duration-[140ms] ${
                              isDefault
                                ? "border-[#FEB400] bg-[#FEB400]/10"
                                : "border-[var(--si-line)] bg-[#100D09]"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  currentSong?.id === song.id
                                    ? togglePlay()
                                    : playSong(song)
                                }
                                aria-label={`Preview ${song.title}`}
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] text-[#FEB400] transition-colors duration-[140ms] hover:border-[#FEB400] hover:bg-[#FEB400] hover:text-[#100D09]"
                              >
                                <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                              </button>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate font-semibold text-white">
                                    {song.title}
                                  </span>
                                  {isCurrentlyPlaying && (
                                    <span className="si-label text-[11px] text-[#FEB400]">
                                      Playing
                                    </span>
                                  )}
                                </div>
                                <div className="si-small text-[0.8125rem]">
                                  {song.audio_url ? (
                                    <span className="font-semibold text-[#7ED99A]">
                                      Uploaded Audio
                                    </span>
                                  ) : (
                                    `Synth Preview (${song.bpm} BPM)`
                                  )}{" "}
                                  &middot; {song.musical_key}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3 text-[0.875rem] font-semibold text-white transition-colors duration-[140ms] focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-[3px] focus-within:outline-white hover:border-[#FEB400] hover:text-[#FEB400]">
                                <Upload className="h-4 w-4" />
                                <span>
                                  {isUploadingThis
                                    ? "Uploading..."
                                    : song.audio_url
                                      ? "Replace Audio"
                                      : "Upload Audio"}
                                </span>
                                <input
                                  type="file"
                                  accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
                                  className="sr-only"
                                  disabled={isUploadingThis}
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f)
                                      void handleQuickUploadSongAudio(song, f);
                                    e.target.value = "";
                                  }}
                                />
                              </label>

                              {isDefault ? (
                                <span className="si-label inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] bg-[#FEB400] px-3.5 text-[#100D09]">
                                  <Check className="h-4 w-4" />
                                  <span>Default</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSetDefaultSong(song.id)}
                                  className="si-btn si-btn--line !min-h-[44px] !px-3.5 !text-[0.875rem]"
                                >
                                  Set Default
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Event Settings + Facebook Group URL + Password Update */}
          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={handleSaveEventSettings}
              className="space-y-4 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6"
            >
              <h2 className="si-h3 flex items-center gap-2 text-white">
                <Settings className="h-5 w-5 text-[#FEB400]" />
                <span>
                  Event &amp; <span className="si-key">Facebook group</span>
                </span>
              </h2>

              <div className="si-field">
                <label htmlFor="ev-name">Event title</label>
                <input
                  id="ev-name"
                  type="text"
                  required
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="ev-subtitle">Subtitle</label>
                <input
                  id="ev-subtitle"
                  type="text"
                  required
                  value={eventSubtitle}
                  onChange={(e) => setEventSubtitle(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="ev-date">
                  Event date and time — Dhaka time (drives countdown)
                </label>
                <input
                  id="ev-date"
                  type="datetime-local"
                  required
                  value={eventDateLocal}
                  onChange={(e) => setEventDateLocal(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="ev-venue">Venue</label>
                <input
                  id="ev-venue"
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="ev-venue-map-url">
                  Venue Google Maps URL (optional)
                </label>
                <input
                  id="ev-venue-map-url"
                  type="url"
                  placeholder="https://maps.app.goo.gl/... or Google Maps place link"
                  value={venueMapUrl}
                  onChange={(e) => setVenueMapUrl(e.target.value)}
                  className="si-input"
                />
                <span className="si-help">
                  Powers the Open Location &amp; Get Directions buttons. Leave
                  blank to search Google Maps by venue name.
                </span>
              </div>

              <div className="si-field">
                <label htmlFor="ev-fb-name">Private Facebook group name</label>
                <input
                  id="ev-fb-name"
                  type="text"
                  required
                  value={fbGroupName}
                  onChange={(e) => setFbGroupName(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="ev-fb-url">Private Facebook group URL</label>
                <input
                  id="ev-fb-url"
                  type="url"
                  required
                  value={fbGroupUrl}
                  onChange={(e) => setFbGroupUrl(e.target.value)}
                  className="si-input"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-3 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-3.5 text-[0.9375rem] text-white">
                <input
                  type="checkbox"
                  checked={autoPlayDefault}
                  onChange={(e) => setAutoPlayDefault(e.target.checked)}
                  className="h-4 w-4 accent-[#FEB400]"
                />
                <span>
                  Start default band song on visitor&apos;s first page click
                </span>
              </label>

              <button type="submit" className="si-btn w-full">
                <Save className="h-4 w-4" />
                <span>Save Settings</span>
              </button>
            </form>

            {/* Change Admin Password */}
            <form
              onSubmit={handleUpdatePassword}
              className="space-y-4 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6"
            >
              <h3 className="si-h3 flex items-center gap-2 text-white">
                <KeyRound className="h-5 w-5 text-[#FEB400]" />
                <span>Change password</span>
              </h3>
              <div className="si-field">
                <label htmlFor="admin-new-pw">New password (8+ characters)</label>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    id="admin-new-pw"
                    type="password"
                    minLength={8}
                    required
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="si-input flex-1"
                  />
                  <button
                    type="submit"
                    disabled={pwSaving}
                    aria-busy={pwSaving}
                    className="si-btn si-btn--line shrink-0"
                  >
                    {pwSaving ? "Saving" : "Update"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDEES & PRIVATE FACEBOOK GROUP INVITES */}
      {activeTab === "attendees" && (
        <section className="space-y-5 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 sm:p-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h2 className="si-h2 text-white">
                People <span className="si-key">registered</span> (
                {filteredRegistrations.length})
              </h2>
              <p className="si-small mt-1">
                Showing{" "}
                <strong className="font-semibold text-white">
                  {filteredRegistrations.length}
                </strong>{" "}
                {filteredRegistrations.length === 1 ? "person" : "people"}
                {" · "}
                <strong className="font-semibold text-[#FEB400]">
                  {filteredPlusOneYesCount} bringing +1
                </strong>{" "}
                ({filteredRegistrations.length + filteredPlusOneYesCount} total
                headcount). Click any +1 pill to cycle Yes / No / Unset.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {hasActiveAttendeeFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setBatchFilter("ALL");
                    setOnlyPendingFb(false);
                    setPlusOneFilter("ALL");
                  }}
                  className="si-link inline-flex min-h-[44px] items-center px-2 text-[0.875rem] font-semibold"
                >
                  Reset filters
                </button>
              )}
              <button
                type="button"
                onClick={() => handleExportCsv(filteredRegistrations)}
                className="si-btn si-btn--line shrink-0"
              >
                <Download className="h-4 w-4" />
                <span>Export CSV ({filteredRegistrations.length})</span>
              </button>
            </div>
          </div>

          {/* +1 Quick-Filter Pills */}
          <div
            role="group"
            aria-label="Filter attendees by plus one status"
            className="flex flex-wrap items-center gap-2"
          >
            {(
              [
                {
                  id: "ALL",
                  label: `All (${registrations.length})`,
                },
                {
                  id: "YES",
                  label: `Bringing +1 (${plusOneYesCount})`,
                },
                {
                  id: "NO",
                  label: `No +1 (${plusOneNoCount})`,
                },
                {
                  id: "EMPTY",
                  label: `Not Set (${plusOneEmptyCount})`,
                },
              ] as const
            ).map((pill) => {
              const active = plusOneFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPlusOneFilter(pill.id)}
                  className={`si-label inline-flex min-h-[44px] cursor-pointer items-center rounded-[4px] border-2 px-3.5 text-[0.8125rem] transition-colors duration-[140ms] ${
                    active
                      ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                      : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Filters */}
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <label htmlFor="att-search" className="sr-only">
                Search attendees
              </label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D9C08A]" />
              <input
                id="att-search"
                type="text"
                placeholder="Search name, roll, contact, batch, or Facebook URL..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="si-input !pl-10"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="att-batch" className="sr-only">
                Filter by batch
              </label>
              <select
                id="att-batch"
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="si-input"
              >
                <option value="ALL">All Batches</option>
                {uniqueBatches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] px-3.5 text-[0.9375rem] text-white md:col-span-3">
              <input
                type="checkbox"
                checked={onlyPendingFb}
                onChange={(e) => setOnlyPendingFb(e.target.checked)}
                className="h-4 w-4 accent-[#FEB400]"
              />
              <span>Pending FB only</span>
            </label>
          </div>

          {/* Table (strictly no halftone grain over tables) */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[0.9375rem]">
              <thead>
                <tr className="border-b border-[var(--si-line)] text-[#D9C08A]">
                  <th className="si-label py-3 pr-4 text-[12px]">Attendee</th>
                  <th className="si-label py-3 pr-4 text-[12px]">Batch</th>
                  <th className="si-label py-3 pr-4 text-[12px]">Roll</th>
                  <th className="si-label py-3 pr-4 text-[12px]">+1</th>
                  <th className="si-label py-3 pr-4 text-[12px]">Contact</th>
                  <th className="si-label py-3 pr-4 text-[12px]">Facebook</th>
                  <th className="si-label py-3 pr-4 text-[12px]">
                    Group Status
                  </th>
                  <th className="si-label py-3 text-right text-[12px]">
                    Remove
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--si-line)]">
                {filteredRegistrations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-[#D9C08A]"
                    >
                      No registrations match this filter yet.
                    </td>
                  </tr>
                ) : (
                  filteredRegistrations.map((reg) => (
                    <tr
                      key={reg.id}
                      className="transition-colors duration-[140ms] hover:bg-[#100D09]/50"
                    >
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold text-white">
                          {reg.full_name}
                        </div>
                        <div className="si-small whitespace-nowrap text-[0.8125rem]">
                          {formatDhakaDateTime(reg.created_at)}
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <span className="si-label rounded-[4px] bg-[#FEB400]/15 px-2 py-0.5 text-[12px] text-[#FEB400]">
                          {reg.batch_number}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <span className="si-num font-semibold text-white">
                          {reg.roll_number ?? "—"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <button
                          type="button"
                          onClick={() => void handleCyclePlusOne(reg)}
                          title="Click to cycle: Unset → Yes → No → Unset"
                          aria-label={`Bringing +1 for ${reg.full_name}: ${
                            reg.bringing_plus_one === true
                              ? "Yes"
                              : reg.bringing_plus_one === false
                                ? "No"
                                : "Not set"
                          }. Click to change.`}
                          className={`si-label inline-flex min-h-[44px] min-w-[78px] cursor-pointer items-center justify-center gap-1 rounded-[4px] border px-2.5 text-[12px] transition-colors duration-[140ms] ${
                            reg.bringing_plus_one === true
                              ? "border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400] hover:bg-[#FEB400]/25"
                              : reg.bringing_plus_one === false
                                ? "border-[var(--si-line-strong)] bg-[#100D09] text-white/85 hover:border-[#FEB400]"
                                : "border-[var(--si-line)] bg-[#100D09]/50 text-[#D9C08A] hover:border-[#FEB400] hover:text-white"
                          }`}
                        >
                          {reg.bringing_plus_one === true ? (
                            <>
                              <Check className="h-3.5 w-3.5 shrink-0" />
                              <span>+1 Yes</span>
                            </>
                          ) : reg.bringing_plus_one === false ? (
                            <span>No</span>
                          ) : (
                            <span>Unset</span>
                          )}
                        </button>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4 text-white/90">
                        {reg.contact}
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <a
                          href={reg.facebook_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="si-link inline-flex min-h-[44px] items-center gap-1.5 font-semibold"
                        >
                          <FacebookIcon className="h-4 w-4" />
                          <span>Open Profile</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <button
                          type="button"
                          onClick={() => handleToggleFbAdded(reg)}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border px-3 text-[0.875rem] font-semibold transition-colors duration-[140ms] ${
                            reg.added_to_fb_group
                              ? "border-[#7ED99A]/50 bg-[#102317] text-[#7ED99A]"
                              : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>
                            {reg.added_to_fb_group ? "Added" : "Mark Added"}
                          </span>
                        </button>
                      </td>
                      <td className="whitespace-nowrap py-3.5 text-right">
                        {confirmDeleteRegId === reg.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeleteRegistration(reg.id)
                              }
                              className="min-h-[44px] rounded-[4px] bg-[#FF8A70] px-3 text-[0.8125rem] font-bold text-[#100D09]"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRegId(null)}
                              className="min-h-[44px] rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] px-2.5 text-[0.8125rem] font-semibold text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRegId(reg.id)}
                            aria-label={`Delete registration for ${reg.full_name}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-[4px] text-[#D9C08A] transition-colors duration-[140ms] hover:bg-[#FF8A70]/15 hover:text-[#FF8A70]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: BANDS ROSTER CONTROL & SONG UPLOAD MANAGER */}
      {activeTab === "bands" && (
        <div className="space-y-6">
          <section className="space-y-5 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="si-h2 text-white">
                  Bands <span className="si-key">on website</span> (
                  {bands.filter((b) => b.is_visible).length} of {bands.length}{" "}
                  visible)
                </h2>
                <p className="si-small mt-1">
                  Toggle visibility, reorder carousel slides, add a band, or
                  select a band below to edit info and upload songs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewBandForm((v) => !v)}
                className={showNewBandForm ? "si-btn si-btn--line" : "si-btn"}
              >
                {showNewBandForm ? (
                  <>
                    <X className="h-4 w-4" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Add New Band</span>
                  </>
                )}
              </button>
            </div>

            {/* Add New Band Form */}
            {showNewBandForm && (
              <form
                onSubmit={handleCreateBand}
                className="space-y-4 rounded-[4px] border border-[#FEB400] bg-[#100D09] p-5"
              >
                <h3 className="si-h3 text-[#FEB400]">Add a performing band</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="si-field">
                    <label htmlFor="nb-name">Band name</label>
                    <input
                      id="nb-name"
                      type="text"
                      required
                      placeholder="Band Name"
                      value={newBandDraft.name}
                      onChange={(e) =>
                        setNewBandDraft({
                          ...newBandDraft,
                          name: e.target.value,
                          slug: slugify(e.target.value),
                        })
                      }
                      className="si-input"
                    />
                  </div>
                  <div className="si-field">
                    <label htmlFor="nb-slug">URL slug</label>
                    <input
                      id="nb-slug"
                      type="text"
                      required
                      placeholder="url-slug"
                      value={newBandDraft.slug}
                      onChange={(e) =>
                        setNewBandDraft({
                          ...newBandDraft,
                          slug: e.target.value,
                        })
                      }
                      className="si-input"
                    />
                  </div>
                  <div className="si-field">
                    <label htmlFor="nb-genre">Genre</label>
                    <input
                      id="nb-genre"
                      type="text"
                      placeholder="Bangla Rock"
                      value={newBandDraft.genre}
                      onChange={(e) =>
                        setNewBandDraft({
                          ...newBandDraft,
                          genre: e.target.value,
                        })
                      }
                      className="si-input"
                    />
                  </div>
                  <div className="si-field">
                    <label htmlFor="nb-slot">Stage slot</label>
                    <input
                      id="nb-slot"
                      type="text"
                      placeholder="9:30 PM"
                      value={newBandDraft.stage_slot}
                      onChange={(e) =>
                        setNewBandDraft({
                          ...newBandDraft,
                          stage_slot: e.target.value,
                        })
                      }
                      className="si-input"
                    />
                  </div>
                  <div className="si-field sm:col-span-2">
                    <label htmlFor="nb-tagline">Short 1-line tagline</label>
                    <input
                      id="nb-tagline"
                      type="text"
                      placeholder="Short tagline"
                      value={newBandDraft.tagline}
                      onChange={(e) =>
                        setNewBandDraft({
                          ...newBandDraft,
                          tagline: e.target.value,
                        })
                      }
                      className="si-input"
                    />
                  </div>
                  <div className="si-field sm:col-span-2 lg:col-span-3">
                    <label htmlFor="nb-bio">Band bio</label>
                    <textarea
                      id="nb-bio"
                      rows={2}
                      placeholder="Band bio"
                      value={newBandDraft.bio}
                      onChange={(e) =>
                        setNewBandDraft({
                          ...newBandDraft,
                          bio: e.target.value,
                        })
                      }
                      className="si-input"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 text-[0.9375rem] text-white">
                    <input
                      type="checkbox"
                      checked={newBandDraft.is_visible}
                      onChange={(e) =>
                        setNewBandDraft({
                          ...newBandDraft,
                          is_visible: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#FEB400]"
                    />
                    <span>Show immediately on the website</span>
                  </label>
                  <button type="submit" className="si-btn">
                    <Save className="h-4 w-4" />
                    <span>Create Band</span>
                  </button>
                </div>
              </form>
            )}

            {/* Band List */}
            <div className="space-y-3">
              {bands.map((band, idx) => {
                const isSelected = selectedBandId === band.id;
                const songCount = songs.filter(
                  (s) => s.band_id === band.id
                ).length;
                return (
                  <div
                    key={band.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-[4px] border p-4 transition-colors duration-[140ms] ${
                      isSelected
                        ? "border-[#FEB400] bg-[#FEB400]/10"
                        : "border-[var(--si-line)] bg-[#100D09]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectBand(band)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="si-label text-[#D9C08A]">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[1.0625rem] font-semibold text-white">
                            {band.name}
                          </span>
                          <span className="si-label text-[12px] text-[#FEB400]">
                            {band.stage_slot}
                          </span>
                          <span className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] px-2 py-0.5 text-[0.75rem] font-semibold text-[#D9C08A]">
                            {songCount} {songCount === 1 ? "song" : "songs"}
                          </span>
                        </div>
                        <div className="si-small truncate text-[0.8125rem]">
                          {band.genre} &middot; /bands/{band.slug}
                        </div>
                      </div>
                    </button>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleMoveBand(band.id, "up")}
                        disabled={idx === 0}
                        aria-label={`Move ${band.name} up`}
                        className="flex h-11 w-11 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] text-white hover:border-[#FEB400] hover:text-[#FEB400] disabled:cursor-not-allowed disabled:border-[#2B2316] disabled:bg-[#2B2316] disabled:text-[#A89878]"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleMoveBand(band.id, "down")}
                        disabled={idx === bands.length - 1}
                        aria-label={`Move ${band.name} down`}
                        className="flex h-11 w-11 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] text-white hover:border-[#FEB400] hover:text-[#FEB400] disabled:cursor-not-allowed disabled:border-[#2B2316] disabled:bg-[#2B2316] disabled:text-[#A89878]"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleBandVisibility(band)}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border px-3 text-[0.875rem] font-semibold transition-colors duration-[140ms] ${
                          band.is_visible
                            ? "border-[#7ED99A]/50 bg-[#102317] text-[#7ED99A]"
                            : "border-[var(--si-line-strong)] bg-[#1C160E] text-[#D9C08A]"
                        }`}
                      >
                        {band.is_visible ? (
                          <>
                            <Eye className="h-4 w-4" />
                            <span>Shown</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-4 w-4" />
                            <span>Hidden</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectBand(band)}
                        className="min-h-[44px] rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3.5 text-[0.875rem] font-semibold text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                      >
                        {isSelected ? "Editing" : "Edit"}
                      </button>

                      {confirmDeleteBandId === band.id ? (
                        <button
                          type="button"
                          onClick={() => void handleDeleteBand(band)}
                          className="min-h-[44px] rounded-[4px] bg-[#FF8A70] px-3.5 text-[0.875rem] font-bold text-[#100D09]"
                        >
                          Confirm Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBandId(band.id)}
                          aria-label={`Delete ${band.name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-[4px] text-[#D9C08A] hover:bg-[#FF8A70]/15 hover:text-[#FF8A70]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {selectedBand && bandDraft && (
            <div className="grid gap-8 lg:grid-cols-12">
              {/* Band Artist Info Editor */}
              <form
                onSubmit={handleSaveBand}
                className="space-y-4 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6 lg:col-span-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="si-h3 text-white">
                    Edit <span className="si-key">artist info</span>
                  </h2>
                  <Link
                    href={`/bands/${selectedBand.slug}`}
                    className="si-link inline-flex min-h-[44px] items-center text-[0.875rem] font-semibold"
                  >
                    View Public Page
                  </Link>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="si-field">
                    <label htmlFor="ed-band-name">Band name</label>
                    <input
                      id="ed-band-name"
                      type="text"
                      required
                      value={bandDraft.name}
                      onChange={(e) =>
                        setBandDraft({ ...bandDraft, name: e.target.value })
                      }
                      className="si-input"
                    />
                  </div>
                  <div className="si-field">
                    <label htmlFor="ed-band-genre">Genre</label>
                    <input
                      id="ed-band-genre"
                      type="text"
                      required
                      value={bandDraft.genre}
                      onChange={(e) =>
                        setBandDraft({ ...bandDraft, genre: e.target.value })
                      }
                      className="si-input"
                    />
                  </div>
                  <div className="si-field">
                    <label htmlFor="ed-band-slot">Stage slot</label>
                    <input
                      id="ed-band-slot"
                      type="text"
                      required
                      value={bandDraft.stage_slot}
                      onChange={(e) =>
                        setBandDraft({
                          ...bandDraft,
                          stage_slot: e.target.value,
                        })
                      }
                      className="si-input"
                    />
                  </div>
                  <div className="si-field">
                    <label htmlFor="ed-band-origin">Origin &amp; accent</label>
                    <div className="flex gap-2">
                      <input
                        id="ed-band-origin"
                        type="text"
                        value={bandDraft.origin}
                        onChange={(e) =>
                          setBandDraft({ ...bandDraft, origin: e.target.value })
                        }
                        className="si-input flex-1"
                      />
                      <input
                        type="color"
                        aria-label="Band accent color"
                        value={bandDraft.accent_color}
                        onChange={(e) =>
                          setBandDraft({
                            ...bandDraft,
                            accent_color: e.target.value,
                          })
                        }
                        className="h-12 w-12 shrink-0 cursor-pointer rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] p-1"
                      />
                    </div>
                  </div>
                </div>

                <div className="si-field">
                  <label htmlFor="ed-band-tagline">Tagline</label>
                  <input
                    id="ed-band-tagline"
                    type="text"
                    required
                    value={bandDraft.tagline}
                    onChange={(e) =>
                      setBandDraft({ ...bandDraft, tagline: e.target.value })
                    }
                    className="si-input"
                  />
                </div>

                <div className="si-field">
                  <label htmlFor="ed-band-photo">
                    Band photo URL or upload
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="ed-band-photo"
                      type="text"
                      placeholder="https://... or /images/..."
                      value={bandDraft.image_url}
                      onChange={(e) =>
                        setBandDraft({
                          ...bandDraft,
                          image_url: e.target.value,
                        })
                      }
                      className="si-input flex-1"
                    />
                    <label className="si-btn si-btn--line shrink-0 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-[3px] focus-within:outline-white">
                      <Upload className="h-4 w-4" />
                      <span>{uploadingMedia ? "Uploading" : "Upload"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const url = await handleUploadToBandMedia(
                            file,
                            "images"
                          );
                          if (url)
                            setBandDraft({ ...bandDraft, image_url: url });
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="si-field">
                  <label htmlFor="ed-band-bio">Full band bio</label>
                  <textarea
                    id="ed-band-bio"
                    rows={4}
                    required
                    value={bandDraft.bio}
                    onChange={(e) =>
                      setBandDraft({ ...bandDraft, bio: e.target.value })
                    }
                    className="si-input"
                  />
                </div>

                <div className="si-field">
                  <label htmlFor="ed-band-members">
                    Members (one per line: Name | Role | Optional Note)
                  </label>
                  <textarea
                    id="ed-band-members"
                    rows={4}
                    value={bandDraft.membersText}
                    onChange={(e) =>
                      setBandDraft({
                        ...bandDraft,
                        membersText: e.target.value,
                      })
                    }
                    className="si-input"
                  />
                </div>

                <button type="submit" className="si-btn w-full">
                  <Save className="h-4 w-4" />
                  <span>Save Band Profile</span>
                </button>
              </form>

              {/* Band's Song Pages Manager */}
              <div className="space-y-4 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6 lg:col-span-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="si-h3 text-white">
                    Song <span className="si-key">pages</span> (
                    {selectedBandSongs.length})
                  </h2>
                  <button
                    type="button"
                    onClick={startNewSong}
                    className="si-btn si-btn--line !min-h-[44px] !px-4"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add Song</span>
                  </button>
                </div>

                {/* Song list with 1-Click Supabase Audio Upload */}
                <div className="space-y-3">
                  {selectedBandSongs.map((song) => {
                    const isDefault = settings?.default_song_id === song.id;
                    const isUploadingThis = uploadingSongId === song.id;
                    return (
                      <div
                        key={song.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-semibold text-white">
                              {song.title}
                            </span>
                            {isDefault && (
                              <span className="si-label rounded-[4px] bg-[#FEB400] px-2 py-0.5 text-[10px] text-[#100D09]">
                                Default
                              </span>
                            )}
                          </div>
                          <div className="si-small text-[0.8125rem]">
                            /songs/{song.slug} &middot;{" "}
                            {song.audio_url ? (
                              <span className="font-semibold text-[#7ED99A]">
                                Audio Uploaded
                              </span>
                            ) : (
                              "Synth Preview"
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#7ED99A]/40 bg-[#102317] px-3 text-[0.8125rem] font-semibold text-[#7ED99A] focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-[3px] focus-within:outline-white">
                            <Upload className="h-3.5 w-3.5" />
                            <span>
                              {isUploadingThis
                                ? "Uploading..."
                                : song.audio_url
                                  ? "Replace MP3"
                                  : "Upload Audio"}
                            </span>
                            <input
                              type="file"
                              accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
                              className="sr-only"
                              disabled={isUploadingThis}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f)
                                  void handleQuickUploadSongAudio(song, f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {!isDefault && (
                            <button
                              type="button"
                              onClick={() => handleSetDefaultSong(song.id)}
                              className="min-h-[44px] rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3 text-[0.8125rem] font-semibold text-[#FEB400] hover:border-[#FEB400]"
                            >
                              Set Default
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditSong(song)}
                            className="min-h-[44px] rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3 text-[0.8125rem] font-semibold text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                          >
                            Edit
                          </button>
                          {confirmDeleteSongId === song.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteSong(song.id)}
                              className="min-h-[44px] rounded-[4px] bg-[#FF8A70] px-3 text-[0.8125rem] font-bold text-[#100D09]"
                            >
                              Confirm Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSongId(song.id)}
                              aria-label={`Delete ${song.title}`}
                              className="flex h-11 w-11 items-center justify-center rounded-[4px] text-[#D9C08A] hover:bg-[#FF8A70]/15 hover:text-[#FF8A70]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Song Create/Edit Form */}
                {editingSongId && (
                  <form
                    onSubmit={handleSaveSong}
                    className="space-y-4 rounded-[4px] border border-[#FEB400] bg-[#100D09] p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="si-label flex items-center gap-1.5 text-[#FEB400]">
                        <Music className="h-4 w-4" />
                        <span>
                          {editingSongId === "new"
                            ? `New Song for ${selectedBand.name}`
                            : `Editing "${songDraft.title}"`}
                        </span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => setEditingSongId(null)}
                        className="si-link inline-flex min-h-[44px] items-center text-[0.875rem] font-semibold"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="si-field">
                        <label htmlFor="sg-title">Song title</label>
                        <input
                          id="sg-title"
                          type="text"
                          required
                          value={songDraft.title}
                          onChange={(e) =>
                            setSongDraft({
                              ...songDraft,
                              title: e.target.value,
                              slug:
                                editingSongId === "new"
                                  ? slugify(e.target.value)
                                  : songDraft.slug,
                            })
                          }
                          className="si-input"
                        />
                      </div>
                      <div className="si-field">
                        <label htmlFor="sg-slug">URL slug</label>
                        <input
                          id="sg-slug"
                          type="text"
                          required
                          value={songDraft.slug}
                          onChange={(e) =>
                            setSongDraft({ ...songDraft, slug: e.target.value })
                          }
                          className="si-input"
                        />
                      </div>
                      <div className="si-field">
                        <label htmlFor="sg-album">Album or EP</label>
                        <input
                          id="sg-album"
                          type="text"
                          value={songDraft.album}
                          onChange={(e) =>
                            setSongDraft({
                              ...songDraft,
                              album: e.target.value,
                            })
                          }
                          className="si-input"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="si-field">
                          <label htmlFor="sg-year">Year</label>
                          <input
                            id="sg-year"
                            type="number"
                            value={songDraft.release_year}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                release_year: Number(e.target.value),
                              })
                            }
                            className="si-input !px-2.5"
                          />
                        </div>
                        <div className="si-field">
                          <label htmlFor="sg-dur">Length</label>
                          <input
                            id="sg-dur"
                            type="text"
                            value={songDraft.duration_label}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                duration_label: e.target.value,
                              })
                            }
                            className="si-input !px-2.5"
                          />
                        </div>
                        <div className="si-field">
                          <label htmlFor="sg-bpm">BPM</label>
                          <input
                            id="sg-bpm"
                            type="number"
                            value={songDraft.bpm}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                bpm: Number(e.target.value),
                              })
                            }
                            className="si-input !px-2.5"
                          />
                        </div>
                      </div>
                      <div className="si-field">
                        <label htmlFor="sg-key">Musical key</label>
                        <input
                          id="sg-key"
                          type="text"
                          value={songDraft.musical_key}
                          onChange={(e) =>
                            setSongDraft({
                              ...songDraft,
                              musical_key: e.target.value,
                            })
                          }
                          className="si-input"
                        />
                      </div>
                      <div className="si-field">
                        <label htmlFor="sg-preset">Synth fallback</label>
                        <select
                          id="sg-preset"
                          value={songDraft.synth_preset}
                          onChange={(e) =>
                            setSongDraft({
                              ...songDraft,
                              synth_preset: e.target.value,
                            })
                          }
                          className="si-input"
                        >
                          {SYNTH_PRESET_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Direct Audio Upload to Supabase Storage */}
                    <div className="space-y-3 rounded-[4px] border border-dashed border-[#FEB400]/60 bg-[#1C160E] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="si-label text-[12px] text-[#FEB400]">
                            Song Audio File (Supabase Storage)
                          </div>
                          <div className="si-small text-[0.8125rem]">
                            Upload MP3, WAV, M4A, OGG, or FLAC (up to 50 MB).
                          </div>
                        </div>
                        <label className="si-btn !min-h-[44px] !px-4 !text-[0.875rem] focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-[3px] focus-within:outline-white">
                          <Upload className="h-4 w-4" />
                          <span>
                            {uploadingMedia ? "Uploading" : "Upload Audio"}
                          </span>
                          <input
                            type="file"
                            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const url = await handleUploadToBandMedia(
                                file,
                                "audio"
                              );
                              if (url)
                                setSongDraft({ ...songDraft, audio_url: url });
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>

                      {songDraft.audio_url && (
                        <div className="space-y-2 pt-1">
                          <audio
                            controls
                            src={songDraft.audio_url}
                            className="h-9 w-full"
                          />
                          <div className="flex items-center justify-between gap-2 text-[0.8125rem]">
                            <span className="truncate font-semibold text-[#7ED99A]">
                              Linked to Supabase audio
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSongDraft({ ...songDraft, audio_url: "" })
                              }
                              className="inline-flex min-h-[44px] items-center font-semibold text-[#FF8A70] underline underline-offset-4"
                            >
                              Remove audio
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="si-field">
                        <label htmlFor="sg-audio-url">Or paste audio URL</label>
                        <input
                          id="sg-audio-url"
                          type="url"
                          placeholder="https://.../song.mp3"
                          value={songDraft.audio_url}
                          onChange={(e) =>
                            setSongDraft({
                              ...songDraft,
                              audio_url: e.target.value,
                            })
                          }
                          className="si-input"
                        />
                      </div>
                    </div>

                    <div className="si-field">
                      <label htmlFor="sg-ext">
                        External Spotify or YouTube link (optional)
                      </label>
                      <input
                        id="sg-ext"
                        type="url"
                        value={songDraft.external_link}
                        onChange={(e) =>
                          setSongDraft({
                            ...songDraft,
                            external_link: e.target.value,
                          })
                        }
                        className="si-input"
                      />
                    </div>

                    <div className="si-field">
                      <label htmlFor="sg-story">
                        Liner notes / story behind the song
                      </label>
                      <textarea
                        id="sg-story"
                        rows={2}
                        value={songDraft.story}
                        onChange={(e) =>
                          setSongDraft({ ...songDraft, story: e.target.value })
                        }
                        className="si-input"
                      />
                    </div>

                    <div className="si-field">
                      <label htmlFor="sg-lyrics">Song lyrics</label>
                      <textarea
                        id="sg-lyrics"
                        rows={5}
                        value={songDraft.lyrics}
                        onChange={(e) =>
                          setSongDraft({ ...songDraft, lyrics: e.target.value })
                        }
                        className="si-input"
                      />
                    </div>

                    <button type="submit" className="si-btn w-full">
                      <Save className="h-4 w-4" />
                      <span>Save Song Page</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: IBA STUDENT STAGE SONG REQUESTS */}
      {activeTab === "requests" && (
        <section className="space-y-5 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6">
          <div>
            <h2 className="si-h2 text-white">
              Student stage <span className="si-key">requests</span> (
              {studentRequests.length})
            </h2>
            <p className="si-small mt-1">
              Songs requested for students to sing live on stage, ordered by
              community upvotes.
            </p>
          </div>

          <div className="space-y-3">
            {studentRequests.length === 0 ? (
              <div className="rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-8 text-center">
                <p className="si-small">
                  No student stage song requests submitted yet.
                </p>
              </div>
            ) : (
              studentRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        {req.song_title}
                      </span>
                      <span className="font-semibold text-[#FEB400]">
                        &mdash; {req.original_artist}
                      </span>
                      <span className="si-label rounded-[4px] bg-[#FEB400]/15 px-2 py-0.5 text-[12px] text-[#FEB400]">
                        {req.upvotes} votes
                      </span>
                    </div>
                    <div className="si-small mt-1 text-[0.875rem]">
                      Requested by {req.requested_by_name} (
                      {req.requested_by_batch})
                      {req.performer_suggestion
                        ? ` · For: ${req.performer_suggestion}`
                        : ""}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteStudentRequest(req.id)}
                    aria-label={`Delete request for ${req.song_title}`}
                    className="flex h-11 w-11 items-center justify-center rounded-[4px] text-[#D9C08A] hover:bg-[#FF8A70]/15 hover:text-[#FF8A70]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 5: IBA COMMUNITY PLAYLIST MODERATION */}
      {activeTab === "playlist" && (
        <section className="space-y-5 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="si-h2 text-white">
                Rock Night <span className="si-key">memory playlist</span>
              </h2>
              <p className="si-small mt-1">
                Songs added by everyone in memory of Rock Night. Copy the
                approved tracklist for Spotify or YouTube, or hide and remove
                entries.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyPlaylist}
              className="si-btn si-btn--line shrink-0"
            >
              {copiedPlaylist ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>
                {copiedPlaylist ? "Copied Tracklist" : "Copy Tracklist"}
              </span>
            </button>
          </div>

          <div className="space-y-3">
            {playlist.length === 0 ? (
              <div className="rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-8 text-center">
                <p className="si-small">
                  No memory playlist tracks submitted yet.
                </p>
              </div>
            ) : (
              playlist.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-[4px] border p-4 ${
                    item.is_approved
                      ? "border-[var(--si-line)] bg-[#100D09]"
                      : "border-[#FF8A70]/60 bg-[#FF8A70]/10"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        {item.song_title}
                      </span>
                      <span className="font-semibold text-[#FEB400]">
                        &mdash; {item.artist_name}
                      </span>
                      <span className="si-label inline-flex items-center gap-1 rounded-[4px] bg-[#1C160E] px-2 py-0.5 text-[12px] text-[#D9C08A]">
                        <Flame className="h-3.5 w-3.5 text-[#FEB400]" />
                        <span>{item.upvotes}</span>
                      </span>
                      {!item.is_approved && (
                        <span className="si-label rounded-[4px] bg-[#2B2316] px-2 py-0.5 text-[11px] text-[#FF8A70]">
                          Hidden
                        </span>
                      )}
                    </div>
                    {item.shoutout && (
                      <p className="si-small mt-1 italic text-white/85">
                        &ldquo;{item.shoutout}&rdquo;
                      </p>
                    )}
                    <div className="si-small mt-1 text-[0.8125rem]">
                      Picked by {item.submitter_name} ({item.batch_number})
                      {item.song_link && (
                        <>
                          {" "}
                          &middot;{" "}
                          <a
                            href={item.song_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="si-link font-semibold"
                          >
                            Listen
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePlaylistApproval(item)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3 text-[0.875rem] font-semibold text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                    >
                      {item.is_approved ? (
                        <>
                          <EyeOff className="h-4 w-4" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-4 w-4" />
                          <span>Show</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePlaylistItem(item.id)}
                      aria-label={`Delete playlist entry ${item.song_title}`}
                      className="flex h-11 w-11 items-center justify-center rounded-[4px] text-[#D9C08A] hover:bg-[#FF8A70]/15 hover:text-[#FF8A70]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
