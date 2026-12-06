import type { CallSignal, PeerConnectionStatus } from "@/lib/video-call-signaling";
import { ICE_SERVERS, mapConnectionState, shouldInitiateOffer } from "@/lib/video-call-signaling";

export interface CallPeerSessionOptions {
  readonly localPeerId: string;
  readonly remotePeerId: string;
  readonly localStream: MediaStream | null;
  readonly onSignal: (signal: CallSignal) => void;
  readonly onRemoteStream: (remotePeerId: string, stream: MediaStream) => void;
  readonly onStatusChange: (remotePeerId: string, status: PeerConnectionStatus) => void;
}

export interface CallPeerSession {
  readonly sendOffer: () => Promise<void>;
  readonly handleSignal: (signal: CallSignal) => Promise<void>;
  readonly syncLocalTracks: (stream: MediaStream | null) => Promise<void>;
  readonly close: () => void;
}

const MEDIA_KINDS: ReadonlyArray<"audio" | "video"> = ["audio", "video"];

function findTransceiverByKind(
  connection: RTCPeerConnection,
  kind: "audio" | "video",
): RTCRtpTransceiver | null {
  for (const transceiver of connection.getTransceivers()) {
    if (transceiver.receiver.track.kind === kind) {
      return transceiver;
    }
  }
  return null;
}

export function createCallPeerSession(options: CallPeerSessionOptions): CallPeerSession {
  const { localPeerId, remotePeerId, onSignal, onRemoteStream, onStatusChange } = options;
  const connection = new RTCPeerConnection({ iceServers: [...ICE_SERVERS] });
  const remoteStream = new MediaStream();
  const queuedCandidates: Array<RTCIceCandidateInit> = [];
  const isPolite = shouldInitiateOffer(localPeerId, remotePeerId);

  let closed = false;
  let makingOffer = false;
  let currentLocalStream: MediaStream | null = options.localStream;

  const applyLocalStream = async (
    stream: MediaStream | null,
    ensureRecvWhenEmpty: boolean,
  ): Promise<boolean> => {
    let needsRenegotiation = false;
    const replacements: Array<Promise<void>> = [];

    for (const kind of MEDIA_KINDS) {
      const track =
        stream === null
          ? null
          : ((kind === "audio" ? stream.getAudioTracks().at(0) : stream.getVideoTracks().at(0)) ??
            null);
      const existing = findTransceiverByKind(connection, kind);

      if (existing !== null) {
        replacements.push(existing.sender.replaceTrack(track));
        if (track !== null && existing.direction !== "sendrecv") {
          existing.direction = "sendrecv";
          needsRenegotiation = true;
        }
      } else if (track !== null && stream !== null) {
        connection.addTrack(track, stream);
        needsRenegotiation = true;
      } else if (ensureRecvWhenEmpty) {
        connection.addTransceiver(kind, { direction: "recvonly" });
        needsRenegotiation = true;
      }
    }

    await Promise.all(replacements);
    return needsRenegotiation;
  };

  const flushQueuedCandidates = async (): Promise<void> => {
    const batch = queuedCandidates.splice(0);
    await Promise.all(
      batch.map(async (candidate) => {
        try {
          await connection.addIceCandidate(candidate);
        } catch {
          // Ignore stale ICE candidates from superseded offers.
        }
      }),
    );
  };

  const sendOffer = async (): Promise<void> => {
    if (closed) {
      return;
    }
    makingOffer = true;
    try {
      await applyLocalStream(currentLocalStream, true);
      const offer = await connection.createOffer();
      if (closed) {
        return;
      }
      await connection.setLocalDescription(offer);
      const sdp = connection.localDescription?.sdp ?? "";
      if (sdp.length > 0) {
        onSignal({ type: "offer", from: localPeerId, to: remotePeerId, sdp });
      }
    } finally {
      makingOffer = false;
    }
  };

  connection.addEventListener("icecandidate", (event) => {
    if (closed || event.candidate === null) {
      return;
    }
    onSignal({
      type: "ice",
      from: localPeerId,
      to: remotePeerId,
      candidate: event.candidate.candidate,
      sdpMid: event.candidate.sdpMid,
      sdpMLineIndex: event.candidate.sdpMLineIndex,
    });
  });

  connection.addEventListener("track", (event) => {
    if (closed) {
      return;
    }
    const existing = remoteStream.getTracks().some((track) => track.id === event.track.id);
    if (!existing) {
      remoteStream.addTrack(event.track);
    }
    onRemoteStream(remotePeerId, new MediaStream(remoteStream.getTracks()));
  });

  connection.addEventListener("connectionstatechange", () => {
    if (closed) {
      return;
    }
    onStatusChange(remotePeerId, mapConnectionState(connection.connectionState));
  });

  const handleSignal = async (signal: CallSignal): Promise<void> => {
    if (closed) {
      return;
    }

    switch (signal.type) {
      case "offer": {
        const offerCollision = makingOffer || connection.signalingState !== "stable";
        if (offerCollision && !isPolite) {
          return;
        }
        if (connection.signalingState !== "stable") {
          await connection.setLocalDescription({ type: "rollback" });
        }
        await connection.setRemoteDescription({ type: "offer", sdp: signal.sdp });
        await applyLocalStream(currentLocalStream, false);
        await flushQueuedCandidates();
        const answer = await connection.createAnswer();
        if (closed) {
          return;
        }
        await connection.setLocalDescription(answer);
        const sdp = connection.localDescription?.sdp ?? "";
        if (sdp.length > 0) {
          onSignal({ type: "answer", from: localPeerId, to: remotePeerId, sdp });
        }
        return;
      }
      case "answer": {
        if (connection.signalingState !== "have-local-offer") {
          return;
        }
        await connection.setRemoteDescription({ type: "answer", sdp: signal.sdp });
        await flushQueuedCandidates();
        return;
      }
      case "ice": {
        const candidateInit: RTCIceCandidateInit = {
          candidate: signal.candidate,
          sdpMid: signal.sdpMid,
          sdpMLineIndex: signal.sdpMLineIndex,
        };
        if (connection.remoteDescription === null) {
          queuedCandidates.push(candidateInit);
          return;
        }
        try {
          await connection.addIceCandidate(candidateInit);
        } catch {
          // Ignore ICE candidates arriving for a closed or superseded description.
        }
      }
    }
  };

  const syncLocalTracks = async (stream: MediaStream | null): Promise<void> => {
    if (closed) {
      return;
    }
    currentLocalStream = stream;
    const needsRenegotiation = await applyLocalStream(stream, false);
    if (needsRenegotiation && connection.signalingState === "stable") {
      await sendOffer();
    }
  };

  const close = (): void => {
    if (closed) {
      return;
    }
    closed = true;
    connection.close();
  };

  return { sendOffer, handleSignal, syncLocalTracks, close };
}