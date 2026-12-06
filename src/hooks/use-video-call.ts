import { useCallback, useEffect, useRef, useState } from "react";
import { REALTIME_SUBSCRIBE_STATES } from "@supabase/supabase-js";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  acquireInitialMedia,
  composeOutboundStream,
  requestScreenShareStream,
  requestSingleMediaTrack,
  stopMediaStream,
} from "@/lib/call-media";
import type {
  CallMediaMode,
  CallParticipant,
  CallSignal,
  PeerConnectionStatus,
  RemoteCallFeed,
} from "@/lib/video-call-signaling";
import {
  callPresenceSchema,
  callSignalSchema,
  describeMediaAccessFallback,
  diffCallPeers,
  shouldInitiateOffer,
} from "@/lib/video-call-signaling";
import type { CallPeerSession } from "@/lib/webrtc-peer";
import { createCallPeerSession } from "@/lib/webrtc-peer";

export interface UseVideoCallOptions {
  readonly roomId: string;
  readonly peerId: string;
  readonly viewerName: string;
}

export interface VideoCallController {
  readonly inCall: boolean;
  readonly isJoining: boolean;
  readonly micOn: boolean;
  readonly cameraOn: boolean;
  readonly screenSharing: boolean;
  readonly mediaMode: CallMediaMode;
  readonly localStream: MediaStream | null;
  readonly callParticipants: ReadonlyArray<CallParticipant>;
  readonly remoteFeeds: ReadonlyArray<RemoteCallFeed>;
  readonly joinCall: () => Promise<void>;
  readonly leaveCall: () => void;
  readonly toggleMic: () => Promise<void>;
  readonly toggleCamera: () => Promise<void>;
  readonly toggleScreenShare: () => Promise<void>;
}

export function useVideoCall({
  roomId,
  peerId,
  viewerName,
}: UseVideoCallOptions): VideoCallController {
  const [inCall, setInCall] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [mediaMode, setMediaMode] = useState<CallMediaMode>("watch-only");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [callParticipants, setCallParticipants] = useState<Array<CallParticipant>>([]);
  const [remoteFeeds, setRemoteFeeds] = useState<Array<RemoteCallFeed>>([]);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const subscribedRef = useRef(false);
  const inCallRef = useRef(false);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const outboundStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, CallPeerSession>>(new Map());
  const participantsRef = useRef<Array<CallParticipant>>([]);
  const presencePayloadRef = useRef<CallParticipant>({
    peerId,
    name: viewerName,
    cameraOn: false,
    micOn: false,
    screenSharing: false,
  });

  presencePayloadRef.current = {
    peerId,
    name: viewerName,
    cameraOn,
    micOn,
    screenSharing,
  };

  const upsertRemoteFeed = useCallback(
    (remotePeerId: string, update: { stream?: MediaStream; status?: PeerConnectionStatus }) => {
      setRemoteFeeds((previous) => {
        const existing = previous.find((entry) => entry.peerId === remotePeerId);
        if (existing === undefined) {
          return [
            ...previous,
            {
              peerId: remotePeerId,
              stream: update.stream ?? null,
              status: update.status ?? "connecting",
            },
          ];
        }
        return previous.map((entry) =>
          entry.peerId === remotePeerId
            ? {
                peerId: entry.peerId,
                stream: update.stream ?? entry.stream,
                status: update.status ?? entry.status,
              }
            : entry,
        );
      });
    },
    [],
  );

  const removeRemoteFeed = useCallback((remotePeerId: string) => {
    setRemoteFeeds((previous) => previous.filter((entry) => entry.peerId !== remotePeerId));
  }, []);

  const sendSignal = useCallback((signal: CallSignal) => {
    const channel = channelRef.current;
    if (channel === null) {
      return;
    }
    void channel.send({ type: "broadcast", event: "webrtc-signal", payload: signal });
  }, []);

  const ensurePeerSession = useCallback(
    (remotePeerId: string): CallPeerSession => {
      const existing = peersRef.current.get(remotePeerId);
      if (existing !== undefined) {
        return existing;
      }
      const session = createCallPeerSession({
        localPeerId: peerId,
        remotePeerId,
        localStream: outboundStreamRef.current,
        onSignal: sendSignal,
        onRemoteStream: (id, stream) => {
          upsertRemoteFeed(id, { stream });
        },
        onStatusChange: (id, status) => {
          upsertRemoteFeed(id, { status });
        },
      });
      peersRef.current.set(remotePeerId, session);
      upsertRemoteFeed(remotePeerId, { status: "connecting" });
      return session;
    },
    [peerId, sendSignal, upsertRemoteFeed],
  );

  const syncPeersWithPresence = useCallback(
    (present: ReadonlyArray<CallParticipant>) => {
      if (!inCallRef.current) {
        return;
      }
      const diff = diffCallPeers(peerId, present, new Set(peersRef.current.keys()));
      for (const droppedId of diff.toDisconnect) {
        peersRef.current.get(droppedId)?.close();
        peersRef.current.delete(droppedId);
        removeRemoteFeed(droppedId);
      }
      for (const joined of diff.toConnect) {
        const session = ensurePeerSession(joined.peerId);
        if (shouldInitiateOffer(peerId, joined.peerId)) {
          void session.sendOffer();
        }
      }
    },
    [ensurePeerSession, peerId, removeRemoteFeed],
  );

  const syncOutboundStreamToPeers = useCallback(async () => {
    const composed = composeOutboundStream(cameraStreamRef.current, screenStreamRef.current);
    outboundStreamRef.current = composed;
    setLocalStream(composed);
    const sessions = [...peersRef.current.values()];
    await Promise.all(sessions.map((session) => session.syncLocalTracks(composed)));
  }, []);

  const closeAllPeersAndMedia = useCallback(() => {
    for (const session of peersRef.current.values()) {
      session.close();
    }
    peersRef.current.clear();
    stopMediaStream(screenStreamRef.current);
    stopMediaStream(cameraStreamRef.current);
    screenStreamRef.current = null;
    cameraStreamRef.current = null;
    outboundStreamRef.current = null;
  }, []);

  useEffect(() => {
    const channel = supabase.channel(`call-room-${roomId}`, {
      config: { broadcast: { self: false }, presence: { key: peerId } },
    });
    channelRef.current = channel;
    subscribedRef.current = false;

    const handlePresenceSync = (): void => {
      const rawState = channel.presenceState<CallParticipant>();
      const participants: Array<CallParticipant> = [];
      for (const entries of Object.values(rawState)) {
        const latest = entries.at(-1);
        const parsed = callPresenceSchema.safeParse(latest);
        if (parsed.success) {
          participants.push(parsed.data);
        }
      }
      participantsRef.current = participants;
      setCallParticipants(participants);
      syncPeersWithPresence(participants);
    };

    channel
      .on("presence", { event: "sync" }, handlePresenceSync)
      .on("broadcast", { event: "webrtc-signal" }, (message) => {
        if (!inCallRef.current) {
          return;
        }
        const parsed = callSignalSchema.safeParse(message["payload"]);
        if (!parsed.success || parsed.data.to !== peerId) {
          return;
        }
        const session = ensurePeerSession(parsed.data.from);
        void session.handleSignal(parsed.data);
      })
      .subscribe((status) => {
        if (status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) {
          subscribedRef.current = true;
          if (inCallRef.current) {
            void channel.track(presencePayloadRef.current);
          }
        }
      });

    return () => {
      subscribedRef.current = false;
      inCallRef.current = false;
      closeAllPeersAndMedia();
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [closeAllPeersAndMedia, ensurePeerSession, peerId, roomId, syncPeersWithPresence]);

  useEffect(() => {
    const channel = channelRef.current;
    if (channel === null || !subscribedRef.current) {
      return;
    }
    if (inCall) {
      void channel.track({ peerId, name: viewerName, cameraOn, micOn, screenSharing });
    }
  }, [cameraOn, inCall, micOn, peerId, screenSharing, viewerName]);

  const joinCall = useCallback(async () => {
    if (inCallRef.current || isJoining) {
      return;
    }
    setIsJoining(true);
    try {
      const media = await acquireInitialMedia();
      cameraStreamRef.current = media.stream;
      outboundStreamRef.current = composeOutboundStream(media.stream, null);
      inCallRef.current = true;
      setMediaMode(media.mode);
      setMicOn(media.micOn);
      setCameraOn(media.cameraOn);
      setScreenSharing(false);
      setLocalStream(outboundStreamRef.current);
      setInCall(true);

      const fallbackNotice = describeMediaAccessFallback(media.mode);
      if (fallbackNotice !== null) {
        toast.info(fallbackNotice);
      }

      const channel = channelRef.current;
      if (channel !== null && subscribedRef.current) {
        void channel.track({
          peerId,
          name: viewerName,
          cameraOn: media.cameraOn,
          micOn: media.micOn,
          screenSharing: false,
        });
      }
      syncPeersWithPresence(participantsRef.current);
    } finally {
      setIsJoining(false);
    }
  }, [isJoining, peerId, syncPeersWithPresence, viewerName]);

  const leaveCall = useCallback(() => {
    inCallRef.current = false;
    closeAllPeersAndMedia();
    setInCall(false);
    setMicOn(false);
    setCameraOn(false);
    setScreenSharing(false);
    setLocalStream(null);
    setRemoteFeeds([]);
    const channel = channelRef.current;
    if (channel !== null && subscribedRef.current) {
      void channel.untrack();
    }
  }, [closeAllPeersAndMedia]);

  const toggleMic = useCallback(async () => {
    const existingAudio = cameraStreamRef.current?.getAudioTracks().at(0);
    if (existingAudio !== undefined) {
      const nextMic = !micOn;
      existingAudio.enabled = nextMic;
      setMicOn(nextMic);
      return;
    }
    const newTrack = await requestSingleMediaTrack("audio");
    if (newTrack === null) {
      toast.error("Microphone is unavailable on this device.");
      return;
    }
    const nextCameraStream = cameraStreamRef.current ?? new MediaStream();
    nextCameraStream.addTrack(newTrack);
    cameraStreamRef.current = nextCameraStream;
    setMicOn(true);
    await syncOutboundStreamToPeers();
  }, [micOn, syncOutboundStreamToPeers]);

  const toggleCamera = useCallback(async () => {
    const existingVideo = cameraStreamRef.current?.getVideoTracks().at(0);
    if (existingVideo !== undefined) {
      const nextCamera = !cameraOn;
      existingVideo.enabled = nextCamera;
      setCameraOn(nextCamera);
      return;
    }
    const newTrack = await requestSingleMediaTrack("video");
    if (newTrack === null) {
      toast.error("Camera is unavailable on this device.");
      return;
    }
    const nextCameraStream = cameraStreamRef.current ?? new MediaStream();
    nextCameraStream.addTrack(newTrack);
    cameraStreamRef.current = nextCameraStream;
    setCameraOn(true);
    await syncOutboundStreamToPeers();
  }, [cameraOn, syncOutboundStreamToPeers]);

  const stopScreenShare = useCallback(async () => {
    stopMediaStream(screenStreamRef.current);
    screenStreamRef.current = null;
    setScreenSharing(false);
    await syncOutboundStreamToPeers();
  }, [syncOutboundStreamToPeers]);

  const toggleScreenShare = useCallback(async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }
    const screenStream = await requestScreenShareStream();
    if (screenStream === null) {
      toast.error("Screen sharing was cancelled or is unavailable.");
      return;
    }
    screenStreamRef.current = screenStream;
    const screenTrack = screenStream.getVideoTracks().at(0);
    if (screenTrack !== undefined) {
      screenTrack.addEventListener("ended", () => {
        void stopScreenShare();
      });
    }
    setScreenSharing(true);
    await syncOutboundStreamToPeers();
  }, [screenSharing, stopScreenShare, syncOutboundStreamToPeers]);

  return {
    inCall,
    isJoining,
    micOn,
    cameraOn,
    screenSharing,
    mediaMode,
    localStream,
    callParticipants,
    remoteFeeds,
    joinCall,
    leaveCall,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
  };
}