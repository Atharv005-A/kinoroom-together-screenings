import { describe, expect, it } from "vitest";

import type { CallParticipant } from "@/lib/video-call-signaling";
import {
  callPresenceSchema,
  callSignalSchema,
  describeMediaAccessFallback,
  diffCallPeers,
  mapConnectionState,
  shouldInitiateOffer,
} from "@/lib/video-call-signaling";

describe("video call peer coordination", () => {
  it("assigns offer initiation deterministically to exactly one peer", () => {
    expect(shouldInitiateOffer("viewer-aaa", "viewer-bbb")).toBe(true);
    expect(shouldInitiateOffer("viewer-bbb", "viewer-aaa")).toBe(false);
    expect(shouldInitiateOffer("viewer-aaa", "viewer-aaa")).toBe(false);
  });

  it("connects newly joined remote peers and disconnects departed peers", () => {
    const present: Array<CallParticipant> = [
      { peerId: "me", name: "Host", cameraOn: true, micOn: true, screenSharing: false },
      { peerId: "peer-1", name: "Maya", cameraOn: true, micOn: false, screenSharing: false },
      { peerId: "peer-2", name: "Leo", cameraOn: false, micOn: true, screenSharing: true },
    ];
    const connected = new Set(["peer-1", "peer-gone"]);

    const diff = diffCallPeers("me", present, connected);

    expect(diff.toConnect.map((peer) => peer.peerId)).toEqual(["peer-2"]);
    expect(diff.toDisconnect).toEqual(["peer-gone"]);
  });
});

describe("video call signal and presence validation", () => {
  it("accepts valid offer, answer, and ICE signaling payloads", () => {
    expect(
      callSignalSchema.safeParse({
        type: "offer",
        from: "peer-a",
        to: "peer-b",
        sdp: "v=0...",
      }).success,
    ).toBe(true);
    expect(
      callSignalSchema.safeParse({
        type: "ice",
        from: "peer-a",
        to: "peer-b",
        candidate: "candidate:1 1 UDP 2122252543 192.0.2.1 54400 typ host",
        sdpMid: "0",
        sdpMLineIndex: 0,
      }).success,
    ).toBe(true);
    expect(callSignalSchema.safeParse({ type: "offer", from: "", to: "peer-b", sdp: "" }).success).toBe(
      false,
    );
  });

  it("validates participant presence payloads", () => {
    expect(
      callPresenceSchema.safeParse({
        peerId: "peer-1",
        name: "Maya",
        cameraOn: true,
        micOn: true,
        screenSharing: false,
      }).success,
    ).toBe(true);
    expect(callPresenceSchema.safeParse({ peerId: "peer-1" }).success).toBe(false);
  });

  it("maps WebRTC connection states and media fallback notices", () => {
    expect(mapConnectionState("connected")).toBe("connected");
    expect(mapConnectionState("connecting")).toBe("connecting");
    expect(mapConnectionState("failed")).toBe("disconnected");
    expect(describeMediaAccessFallback("full")).toBeNull();
    expect(describeMediaAccessFallback("audio-only")).toContain("microphone only");
    expect(describeMediaAccessFallback("watch-only")).toContain("watch-only");
  });
});