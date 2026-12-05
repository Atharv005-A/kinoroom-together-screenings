const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const VIEWER_NAME_STORAGE_KEY = "kinoroom_viewer_name";
const NON_ALPHANUMERIC_RE = /[^A-Z0-9]/gu;
const VALID_CODE_RE = /^[A-Z0-9]{4,12}$/u;

export function generateRoomCode(length = 6): string {
  const safeLength = Math.max(4, Math.min(12, Math.trunc(length)));
  let result = "";
  for (let index = 0; index < safeLength; index += 1) {
    const charIndex = Math.floor(Math.random() * CODE_ALPHABET.length);
    const char = CODE_ALPHABET.at(charIndex) ?? "K";
    result += char;
  }
  return result;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replaceAll(NON_ALPHANUMERIC_RE, "");
}

export function isValidRoomCode(raw: string): boolean {
  return VALID_CODE_RE.test(normalizeRoomCode(raw));
}

export function computeSyncedPlaybackSeconds(
  playbackSeconds: number,
  playbackUpdatedAtIso: string,
  isPlaying: boolean,
  nowMs: number,
  durationSeconds: number | null,
): number {
  const baseSeconds = Number.isFinite(playbackSeconds) ? Math.max(0, playbackSeconds) : 0;
  let computed = baseSeconds;

  if (isPlaying) {
    const updatedMs = Date.parse(playbackUpdatedAtIso);
    if (Number.isFinite(updatedMs)) {
      const elapsedSeconds = Math.max(0, (nowMs - updatedMs) / 1000);
      computed = baseSeconds + elapsedSeconds;
    }
  }

  if (durationSeconds !== null && Number.isFinite(durationSeconds) && durationSeconds > 0) {
    return Math.min(computed, durationSeconds);
  }
  return computed;
}

export function formatTimecode(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "00:00";
  }
  const whole = Math.trunc(totalSeconds);
  const hours = Math.trunc(whole / 3600);
  const minutes = Math.trunc((whole % 3600) / 60);
  const seconds = whole % 60;
  const paddedMinutes = String(minutes).padStart(2, "0");
  const paddedSeconds = String(seconds).padStart(2, "0");

  if (hours > 0) {
    return `${String(hours)}:${paddedMinutes}:${paddedSeconds}`;
  }
  return `${paddedMinutes}:${paddedSeconds}`;
}

export function readStoredViewerName(): string {
  try {
    const saved = window.localStorage.getItem(VIEWER_NAME_STORAGE_KEY);
    if (saved !== null && saved.trim().length > 0) {
      return saved.trim().slice(0, 40);
    }
  } catch {
    return createDefaultViewerName();
  }
  const generated = createDefaultViewerName();
  saveStoredViewerName(generated);
  return generated;
}

export function saveStoredViewerName(name: string): string {
  const cleaned = name.trim().slice(0, 40);
  if (cleaned.length === 0) {
    return createDefaultViewerName();
  }
  try {
    window.localStorage.setItem(VIEWER_NAME_STORAGE_KEY, cleaned);
  } catch {
    return cleaned;
  }
  return cleaned;
}

function createDefaultViewerName(): string {
  const suffix = Math.floor(100 + Math.random() * 900);
  return `Guest ${String(suffix)}`;
}