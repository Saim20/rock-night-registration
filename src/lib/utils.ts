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
  if (!/^https?:\/\//i.test(cleaned)) {
    if (/^(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com)\//i.test(cleaned)) {
      cleaned = `https://${cleaned}`;
    } else if (/^[a-zA-Z0-9._-]+$/.test(cleaned)) {
      cleaned = `https://www.facebook.com/${cleaned}`;
    }
  }
  return cleaned;
}

export function isValidFacebookUrl(url: string): boolean {
  return /^https?:\/\/(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com)\/.+/i.test(
    url.trim()
  );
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

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input.trim().toLowerCase());
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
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

export const IBA_SUGGESTED_BATCHES = [
  "BBA 31",
  "BBA 32",
  "BBA 33",
  "BBA 34",
  "BBA 35",
] as const;
