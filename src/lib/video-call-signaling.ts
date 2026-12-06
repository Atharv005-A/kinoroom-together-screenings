import { z } from "zod";

export const ICE_SERVERS: ReadonlyArray<RTCIceServer> = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export const callPresenceSchema = z.object({
  peerId: z.string().min(1),
  name: z.string().min(1),
  cameraOn: z.boolean(),
  micOn: z.boolean(),
  screenSharing: z.boolean(),
});

export const callSignalSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("offer"),
    from: z.string().min(1),
    to: z.string().min(1),
    sdp: z.string().min(1),
  }),
  z.object({
    type: z.literal("answer"),
    from: z.string().min(1),
    to: z.string().min(1),
    sdp: z.string().min(1),
  }),
  z.object({
    type: z.literal("ice"),
    from: z.string().min(1),
    to: z.string().min(1),
    candidate: z.string(),
    sdpMid: z.string().nullable(),
    sdpMLineIndex: z.number().nullable(),
  }),
]);

export type CallParticipant = z.infer<typeof callPresenceSchema>;
export type CallSignal = z.infer<typeof callSignalSchema>;
export type CallMediaMode = "full" | "audio-only" | "watch-only";
export type PeerConnectionStatus = "connecting" | "connected" | "disconnected";

export interface RemoteCallFeed {
  readonly peerId: string;
  readonly stream: MediaStream | null;
  readonly status: PeerConnectionStatus;
}

export interface PeerSyncDiff {
  readonly toConnect: Array<CallParticipant>;
  readonly toDisconnect: Array<string>;
}

export function shouldInitiateOffer(localPeerId: string, remotePeerId: string): boolean {
  return localPeerId < remotePeerId;
}

export function diffCallPeers(
  localPeerId: string,
  presentPeers: ReadonlyArray<CallParticipant>,
  connectedPeerIds: ReadonlySet<string>,
): PeerSyncDiff {
  const activeRemoteIds = new Set<string>();
  const toConnect: Array<CallParticipant> = [];

  for (const participant of presentPeers) {
    if (participant.peerId !== localPeerId) {
      activeRemoteIds.add(participant.peerId);
      if (!connectedPeerIds.has(participant.peerId)) {
        toConnect.push(participant);
      }
    }
  }

  const toDisconnect: Array<string> = [];
  for (const connectedId of connectedPeerIds) {
    if (!activeRemoteIds.has(connectedId)) {
      toDisconnect.push(connectedId);
    }
  }

  return { toConnect, toDisconnect };
}

export function mapConnectionState(state: RTCPeerConnectionState): PeerConnectionStatus {
  if (state === "connected") {
    return "connected";
  }
  if (state === "disconnected" || state === "failed" || state === "closed") {
    return "disconnected";
  }
  return "connecting";
}

export function describeMediaAccessFallback(mode: CallMediaMode): string | null {
  if (mode === "full") {
    return null;
  }
  if (mode === "audio-only") {
    return "Camera unavailable — joined the call with microphone only.";
  }
  return "Camera and microphone unavailable — joined in watch-only mode.";
}