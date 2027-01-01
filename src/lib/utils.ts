export function normalizeBatchNumber(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  // Batch numbers must be a single positive integer (BBA is the canonical prefix)
  const match = cleaned.match(/^(?:bba\s*[-#]?\s*)?0*([1-9]\d{0,2})$/i);
  if (!match) return "";
  return `BBA ${Number(match[1])}`;
}

export function extractBatchDigits(raw: string): string {
  const cleaned = raw.trim();
  const match = cleaned.match(/^(?:bba\s*[-#]?\s*)?(\d{1,3})$/i);
  if (match) return match[1].replace(/^0+(?=\d)/, "");
  return cleaned.replace(/\D/g, "").slice(0, 3);
}

export function parseRollNumber(
  raw: string | number | null | undefined
): number | null {
  if (typeof raw === "number") {
    return Number.isInteger(raw) && raw >= 1 && raw <= 99999 ? raw : null;
  }
  const cleaned = String(raw ?? "").trim();
  const match = cleaned.match(/^0*([1-9]\d{0,4})$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isInteger(num) && num >= 1 && num <= 99999 ? num : null;
}

export function isValidRollNumber(
  raw: string | number | null | undefined
): boolean {
  return parseRollNumber(raw) !== null;
}

export function normalizeFacebookUrl(raw: string): string {
  let cleaned = raw.trim();
  if (!cleaned) return "";

  // Extract a Facebook URL if the mobile app copied extra share text around it
  const embedded = cleaned.match(
    /(?:https?:\/\/)?(?:www\.|m\.|mbasic\.|web\.)?(?:facebook\.com|fb\.com|fb\.me)\/[^\s"'<>]+/i
  );
  if (embedded) {
    cleaned = embedded[0].replace(/[.,;!?)]+$/, "");
  }

  if (!/^https?:\/\//i.test(cleaned)) {
    if (
      /^(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com|fb\.me)\//i.test(
        cleaned
      )
    ) {
      cleaned = `https://${cleaned}`;
    } else if (/^[a-zA-Z0-9._-]+$/.test(cleaned)) {
      cleaned = `https://www.facebook.com/${cleaned}`;
    }
  }
  return cleaned;
}

export function isValidFacebookUrl(url: string): boolean {
  return /^https?:\/\/(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com|fb\.me)\/.+/i.test(
    url.trim()
  );
}

export function getVenueMapUrl(
  venue: string,
  venueMapUrl?: string | null
): string {
  const custom = venueMapUrl?.trim();
  if (custom && /^https?:\/\/.+/i.test(custom)) {
    return custom;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    venue.trim() || "IBA, University of Dhaka"
  )}`;
}

export function getVenueDirectionsUrl(
  venue: string,
  venueMapUrl?: string | null
): string {
  const custom = venueMapUrl?.trim() ?? "";
  let destination = venue.trim() || "IBA, University of Dhaka";

  if (custom && /^https?:\/\/.+/i.test(custom)) {
    const pinMatch = custom.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    const queryCoordMatch = custom.match(
      /[?&](?:q|query|destination)=(-?\d+\.\d+),(-?\d+\.\d+)/
    );
    const atMatch = custom.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);

    if (pinMatch) {
      destination = `${pinMatch[1]},${pinMatch[2]}`;
    } else if (queryCoordMatch) {
      destination = `${queryCoordMatch[1]},${queryCoordMatch[2]}`;
    } else if (atMatch) {
      destination = `${atMatch[1]},${atMatch[2]}`;
    } else {
      try {
        const parsed = new URL(custom);
        const query =
          parsed.searchParams.get("query") ||
          parsed.searchParams.get("q") ||
          parsed.searchParams.get("destination");
        if (query && query.trim()) {
          destination = query.trim();
        }
      } catch {
        // Fall back to venue name
      }
    }
  }

  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    destination
  )}`;
}

export function normalizeContact(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  if (value.includes("@")) {
    return value.toLowerCase();
  }
  const digits = value.replace(/[\s\-()+.]/g, "");
  // Normalize Bangladesh country prefix (+8801XXXXXXXXX -> 01XXXXXXXXX) so phone matching is consistent
  if (/^8801\d{9}$/.test(digits)) {
    return digits.slice(2);
  }
  return digits || value.toLowerCase();
}

export function isValidContact(contact: string): boolean {
  const value = contact.trim();
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
  const digits = value.replace(/[\s\-()+.]/g, "");
  const isPhone = /^\d{8,15}$/.test(digits);
  return isEmail || isPhone;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// Pure-JS FIPS 180-4 SHA-256 fallback for non-secure HTTP contexts (e.g. testing from a phone over LAN IP)
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256FallbackHex(bytes: Uint8Array): string {
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 =
        ((e >>> 6) | (e << 26)) ^
        ((e >>> 11) | (e << 21)) ^
        ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 =
        ((a >>> 2) | (a << 30)) ^
        ((a >>> 13) | (a << 19)) ^
        ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, "0"))
    .join("");
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input.trim().toLowerCase());
  if (typeof crypto !== "undefined" && crypto.subtle?.digest) {
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return sha256FallbackHex(data);
}

export async function buildIdentityHash(
  rollNumber: number,
  contact: string
): Promise<string> {
  return sha256Hex(`${rollNumber}:${normalizeContact(contact)}`);
}

export function getOrCreateVoterToken(): string {
  if (typeof window === "undefined") return "server-token";
  const key = "rn2027_voter_token";
  let token = window.localStorage.getItem(key);
  if (!token || token.length < 12) {
    token =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `rn-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
    window.localStorage.setItem(key, token);
  }
  return token;
}

export function formatRelativeTime(isoDate: string): string {
  const then = new Date(isoDate).getTime();
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - then) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function getBandFallbackImage(slug: string): string {
  if (slug.includes("dhanmondi")) return "/images/band-dhanmondi-overdrive.jpg";
  if (slug.includes("crimson")) return "/images/band-crimson-circuit.svg";
  if (slug.includes("curzon")) return "/images/band-curzon-sound.svg";
  return "/images/hero-stage.jpg";
}

export const IBA_CURRENT_BATCHES = [
  "BBA 31",
  "BBA 32",
  "BBA 33",
  "BBA 34",
  "BBA 35",
] as const;

export const IBA_SUGGESTED_BATCHES = IBA_CURRENT_BATCHES;

// Alumni BBA batches ordered newest-first (BBA 30 down to BBA 1)
export const IBA_ALUMNI_BATCHES = Array.from(
  { length: 30 },
  (_, idx) => `BBA ${30 - idx}`
);

export function isAlumniBatch(raw: string): boolean {
  const digits = Number(extractBatchDigits(raw));
  return Number.isInteger(digits) && digits >= 1 && digits <= 30;
}

const LOCAL_STORE_EVENT = "rn2027-local-store-change";

export function subscribeLocalStore(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(LOCAL_STORE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(LOCAL_STORE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function readLocalStoreValue(key: string | null): string {
  if (!key || typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function writeLocalStoreValue(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new Event(LOCAL_STORE_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function parseStoredNumberSet(raw: string): Set<number> {
  if (!raw) return new Set<number>();
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set<number>();
    return new Set(
      arr.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    );
  } catch {
    return new Set<number>();
  }
}

export function addNumberToLocalStore(key: string, id: number): void {
  const existing = parseStoredNumberSet(readLocalStoreValue(key));
  existing.add(id);
  writeLocalStoreValue(key, JSON.stringify(Array.from(existing)));
}

export function removeNumberFromLocalStore(key: string, id: number): void {
  const existing = parseStoredNumberSet(readLocalStoreValue(key));
  if (!existing.has(id)) return;
  existing.delete(id);
  writeLocalStoreValue(key, JSON.stringify(Array.from(existing)));
}
