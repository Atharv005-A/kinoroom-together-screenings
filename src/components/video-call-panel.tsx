import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useVideoCall } from "@/hooks/use-video-call";

export interface VideoCallPanelProps {
  readonly roomId: string;
  readonly peerId: string;
  readonly viewerName: string;
}

interface CallVideoTileProps {
  readonly stream: MediaStream | null;
  readonly label: string;
  readonly muted: boolean;
  readonly mirror: boolean;
  readonly videoActive: boolean;
  readonly micOn: boolean;
  readonly screenSharing: boolean;
  readonly statusLabel: string | null;
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/u).filter((part) => part.length > 0);
  const first = parts.at(0)?.at(0) ?? "G";
  const second = parts.at(1)?.at(0) ?? "";
  return `${first}${second}`.toUpperCase();
}

function CallVideoTile({
  stream,
  label,
  muted,
  mirror,
  videoActive,
  micOn,
  screenSharing,
  statusLabel,
}: CallVideoTileProps): ReactElement {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasFrame, setHasFrame] = useState(false);

  useEffect(() => {
    const element = videoRef.current;
    if (element === null) {
      return;
    }
    element.srcObject = stream;
    setHasFrame(false);
    if (stream !== null) {
      const startPlay = async (): Promise<void> => {
        try {
          await element.play();
        } catch {
          // Browser autoplay policy may defer playback until user interaction.
        }
      };
      void startPlay();
    }
  }, [stream]);

  const showVideo = stream !== null && videoActive && hasFrame;
  const fallbackStatus = statusLabel ?? (videoActive ? "Connecting..." : null);

  return (
    <div className="relative aspect-video overflow-hidden rounded-md border border-border bg-surface-elevated">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        onLoadedData={(event) => {
          if (event.currentTarget.videoWidth > 0) {
            setHasFrame(true);
          }
        }}
        onPlaying={(event) => {
          if (event.currentTarget.videoWidth > 0) {
            setHasFrame(true);
          }
        }}
        className={
          showVideo
            ? mirror
              ? "h-full w-full -scale-x-100 object-cover"
              : screenSharing
                ? "h-full w-full bg-background object-contain"
                : "h-full w-full object-cover"
            : "pointer-events-none absolute h-0 w-0 opacity-0"
        }
      />

      {showVideo ? null : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card font-display text-lg tracking-wider text-primary">
            {initialsFromName(label)}
          </div>
          {fallbackStatus === null ? null : (
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {fallbackStatus}
            </span>
          )}
        </div>
      )}

      <div className="cinema-poster-scrim pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 px-2.5 py-1.5">
        <span className="truncate text-xs font-medium text-foreground">{label}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          {screenSharing ? (
            <span className="rounded bg-primary/20 px-1.5 py-0.5 font-mono text-[10px] uppercase text-primary">
              Screen
            </span>
          ) : null}
          {micOn ? (
            <Mic className="size-3.5 text-primary" aria-label="Microphone on" />
          ) : (
            <MicOff className="size-3.5 text-destructive" aria-label="Microphone muted" />
          )}
        </div>
      </div>
    </div>
  );
}

export function VideoCallPanel({
  roomId,
  peerId,
  viewerName,
}: VideoCallPanelProps): ReactElement {
  const call = useVideoCall({ roomId, peerId, viewerName });
  const remoteParticipants = call.callParticipants.filter((entry) => entry.peerId !== peerId);
  const totalInCall = call.inCall
    ? Math.max(call.callParticipants.length, remoteParticipants.length + 1)
    : call.callParticipants.length;

  if (!call.inCall) {
    const liveText =
      totalInCall > 0
        ? `${String(totalInCall)} ${totalInCall === 1 ? "viewer" : "viewers"} live on video call`
        : "Stream your camera or screen live with everyone in this room";

    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={
              totalInCall > 0
                ? "cinema-live-dot h-2.5 w-2.5 shrink-0 rounded-full bg-live"
                : "h-2.5 w-2.5 shrink-0 rounded-full bg-muted-foreground"
            }
          />
          <div className="min-w-0">
            <h2 className="font-display text-xl tracking-wide leading-none text-foreground">
              VIDEO CALL
            </h2>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{liveText}</p>
          </div>
        </div>

        <Button
          variant="cinema"
          size="sm"
          disabled={call.isJoining}
          onClick={() => {
            void call.joinCall();
          }}
        >
          <Video />
          {call.isJoining
            ? "Joining..."
            : totalInCall > 0
              ? "Join Video Call"
              : "Start Video Call"}
        </Button>
      </section>
    );
  }

  const localWatchOnly = call.mediaMode === "watch-only" && !call.cameraOn && !call.screenSharing;

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="cinema-live-dot h-2.5 w-2.5 rounded-full bg-live" />
          <h2 className="font-display text-xl tracking-wide leading-none text-foreground">
            LIVE CALL
          </h2>
          <span className="rounded bg-surface-elevated px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
            {totalInCall} live
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant={call.micOn ? "secondary" : "destructive"}
            size="icon"
            aria-label={call.micOn ? "Mute microphone" : "Unmute microphone"}
            onClick={() => {
              void call.toggleMic();
            }}
          >
            {call.micOn ? <Mic /> : <MicOff />}
          </Button>
          <Button
            variant={call.cameraOn ? "secondary" : "destructive"}
            size="icon"
            aria-label={call.cameraOn ? "Turn camera off" : "Turn camera on"}
            onClick={() => {
              void call.toggleCamera();
            }}
          >
            {call.cameraOn ? <Video /> : <VideoOff />}
          </Button>
          <Button
            variant={call.screenSharing ? "cinema" : "secondary"}
            size="sm"
            aria-label={call.screenSharing ? "Stop sharing screen" : "Share screen"}
            onClick={() => {
              void call.toggleScreenShare();
            }}
          >
            <MonitorUp />
            {call.screenSharing ? "Stop Share" : "Share Screen"}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            aria-label="Leave video call"
            onClick={call.leaveCall}
          >
            <PhoneOff />
            Leave
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 md:grid-cols-3">
        <CallVideoTile
          stream={call.localStream}
          label={`${viewerName} (You)`}
          muted={true}
          mirror={call.cameraOn && !call.screenSharing}
          videoActive={call.cameraOn || call.screenSharing}
          micOn={call.micOn}
          screenSharing={call.screenSharing}
          statusLabel={localWatchOnly ? "Watch only" : call.cameraOn ? null : "Camera off"}
        />

        {remoteParticipants.map((participant) => {
          const feed = call.remoteFeeds.find((entry) => entry.peerId === participant.peerId);
          const stream = feed?.stream ?? null;
          const statusLabel =
            feed?.status === "disconnected"
              ? "Reconnecting..."
              : !participant.cameraOn && !participant.screenSharing
                ? "Camera off"
                : feed?.status === "connected"
                  ? null
                  : "Connecting...";

          return (
            <CallVideoTile
              key={participant.peerId}
              stream={stream}
              label={participant.name}
              muted={false}
              mirror={false}
              videoActive={participant.cameraOn || participant.screenSharing}
              micOn={participant.micOn}
              screenSharing={participant.screenSharing}
              statusLabel={statusLabel}
            />
          );
        })}
      </div>
    </section>
  );
}