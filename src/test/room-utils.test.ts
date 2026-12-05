import { describe, expect, it } from "vitest";

import {
  computeSyncedPlaybackSeconds,
  formatTimecode,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
} from "@/lib/room-utils";

describe("room code utilities", () => {
  it("normalizes whitespace, case, and punctuation out of room codes", () => {
    expect(normalizeRoomCode("  ki-no 42! ")).toBe("KINO42");
  });

  it("accepts 4 to 12 alphanumeric room codes and rejects shorter or invalid ones", () => {
    expect(isValidRoomCode("KINO42")).toBe(true);
    expect(isValidRoomCode("AB12")).toBe(true);
    expect(isValidRoomCode("AB1")).toBe(false);
    expect(isValidRoomCode("TOO_LONG_ROOM_CODE_123")).toBe(false);
  });

  it("generates uppercase alphanumeric room codes of the requested length", () => {
    const code = generateRoomCode(6);
    expect(code).toHaveLength(6);
    expect(isValidRoomCode(code)).toBe(true);
  });
});

describe("playback synchronization math", () => {
  it("holds the saved timestamp steady while paused", () => {
    const seconds = computeSyncedPlaybackSeconds(
      42.5,
      "2026-12-05T18:00:00.000Z",
      false,
      Date.parse("2026-12-05T18:00:25.000Z"),
      120,
    );
    expect(seconds).toBe(42.5);
  });

  it("advances playback by elapsed wall-clock time while playing", () => {
    const seconds = computeSyncedPlaybackSeconds(
      30,
      "2026-12-05T18:00:00.000Z",
      true,
      Date.parse("2026-12-05T18:00:12.500Z"),
      120,
    );
    expect(seconds).toBe(42.5);
  });

  it("clamps synced playback at the film duration", () => {
    const seconds = computeSyncedPlaybackSeconds(
      50,
      "2026-12-05T18:00:00.000Z",
      true,
      Date.parse("2026-12-05T18:05:00.000Z"),
      52,
    );
    expect(seconds).toBe(52);
  });
});

describe("timecode formatting", () => {
  it("formats minutes, seconds, and hours cleanly", () => {
    expect(formatTimecode(0)).toBe("00:00");
    expect(formatTimecode(65)).toBe("01:05");
    expect(formatTimecode(3661)).toBe("1:01:01");
    expect(formatTimecode(-5)).toBe("00:00");
  });
});