import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Maximize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { MOVIES, getMovieById } from "@/lib/movies";
import type { WatchRoom } from "@/lib/rooms-api";
import { updateRoomPlayback } from "@/lib/rooms-api";
import { computeSyncedPlaybackSeconds, formatTimecode } from "@/lib/room-utils";

export interface SyncedPlayerProps {
  readonly room: WatchRoom;
}

const DRIFT_THRESHOLD_SECONDS = 1.25;

async function attemptVideoPlay(video: HTMLVideoElement): Promise<boolean> {
  try {
    await video.play();
    return true;
  } catch {
    return false;
  }
}

export function SyncedPlayer({ room }: SyncedPlayerProps): ReactElement {
  const queryClient = useQueryClient();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(room.playback_seconds);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [autoplayMutedNotice, setAutoplayMutedNotice] = useState(false);

  const movie = getMovieById(room.movie_id);

  const syncMutation = useMutation({
    mutationFn: (next: { isPlaying: boolean; playbackSeconds: number; movieId?: string }) =>
      updateRoomPlayback(room.id, next),
    onSuccess: (updatedRoom) => {
      queryClient.setQueryData(["watch-room", room.code], updatedRoom);
      void queryClient.invalidateQueries({ queryKey: ["watch-rooms"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not sync playback.");
    },
  });

  useEffect(() => {
    const video = videoRef.current;
    if (video === null) {
      return;
    }

    const knownDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
    const targetSeconds = computeSyncedPlaybackSeconds(
      room.playback_seconds,
      room.playback_updated_at,
      room.is_playing,
      Date.now(),
      knownDuration,
    );

    if (Math.abs(video.currentTime - targetSeconds) > DRIFT_THRESHOLD_SECONDS) {
      video.currentTime = targetSeconds;
      setCurrentTime(targetSeconds);
    }

    if (room.is_playing) {
      const startPlayback = async (): Promise<void> => {
        const played = await attemptVideoPlay(video);
        if (!played) {
          video.muted = true;
          setMuted(true);
          setAutoplayMutedNotice(true);
          await attemptVideoPlay(video);
        }
      };
      if (video.paused) {
        void startPlayback();
      }
      return;
    }

    if (!video.paused) {
      video.pause();
    }
  }, [room.is_playing, room.movie_id, room.playback_seconds, room.playback_updated_at]);

  const syncPlayPause = (): void => {
    const video = videoRef.current;
    const seconds = video === null ? currentTime : video.currentTime;
    const nextPlaying = !room.is_playing;
    if (video !== null) {
      if (nextPlaying) {
        void attemptVideoPlay(video);
      } else {
        video.pause();
      }
    }
    syncMutation.mutate({ isPlaying: nextPlaying, playbackSeconds: seconds });
  };

  const syncSeek = (nextSeconds: number): void => {
    const clamped =
      duration > 0 ? Math.max(0, Math.min(duration, nextSeconds)) : Math.max(0, nextSeconds);
    const video = videoRef.current;
    if (video !== null) {
      video.currentTime = clamped;
    }
    setCurrentTime(clamped);
    syncMutation.mutate({ isPlaying: room.is_playing, playbackSeconds: clamped });
  };

  const toggleMute = (): void => {
    const video = videoRef.current;
    const nextMuted = !muted;
    if (video !== null) {
      video.muted = nextMuted;
    }
    setMuted(nextMuted);
    if (!nextMuted) {
      setAutoplayMutedNotice(false);
    }
  };

  const enterFullscreen = (): void => {
    const video = videoRef.current;
    if (video !== null) {
      const runFullscreen = async (): Promise<void> => {
        try {
          await video.requestFullscreen();
        } catch {
          toast.error("Fullscreen is unavailable on this browser.");
        }
      };
      void runFullscreen();
    }
  };

  const switchMovie = (nextMovieId: string): void => {
    if (nextMovieId === room.movie_id) {
      return;
    }
    const nextMovie = getMovieById(nextMovieId);
    setCurrentTime(0);
    setDuration(0);
    syncMutation.mutate({
      isPlaying: false,
      playbackSeconds: 0,
      movieId: nextMovie.id,
    });
    toast.success(`Switched room to ${nextMovie.title}.`);
  };

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="relative aspect-video bg-background">
          <video
            ref={videoRef}
            key={movie.id}
            src={movie.streamUrl}
            poster={movie.poster}
            playsInline
            preload="metadata"
            muted={muted}
            onLoadedMetadata={(event) => {
              const video = event.currentTarget;
              const loadedDuration = Number.isFinite(video.duration) ? video.duration : 0;
              setDuration(loadedDuration);
              const target = computeSyncedPlaybackSeconds(
                room.playback_seconds,
                room.playback_updated_at,
                room.is_playing,
                Date.now(),
                loadedDuration > 0 ? loadedDuration : null,
              );
              video.currentTime = target;
              setCurrentTime(target);
              if (room.is_playing) {
                const resume = async (): Promise<void> => {
                  const played = await attemptVideoPlay(video);
                  if (!played) {
                    video.muted = true;
                    setMuted(true);
                    setAutoplayMutedNotice(true);
                    await attemptVideoPlay(video);
                  }
                };
                void resume();
              }
            }}
            onTimeUpdate={(event) => {
              setCurrentTime(event.currentTarget.currentTime);
            }}
            onEnded={() => {
              if (room.is_playing) {
                syncMutation.mutate({ isPlaying: false, playbackSeconds: 0 });
              }
            }}
            onClick={syncPlayPause}
            className="h-full w-full cursor-pointer object-contain"
          />

          {autoplayMutedNotice ? (
            <div className="absolute right-3 top-3">
              <Button variant="cinema" size="sm" onClick={toggleMute}>
                <Volume2 />
                Unmute audio
              </Button>
            </div>
          ) : null}
        </div>

        <div className="space-y-3 border-t border-border bg-card px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="w-12 font-mono text-xs text-muted-foreground">
              {formatTimecode(currentTime)}
            </span>
            <input
              type="range"
              aria-label="Seek timeline"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.5}
              value={Math.min(currentTime, duration > 0 ? duration : 100)}
              onChange={(event) => {
                const nextVal = Number(event.target.value);
                if (Number.isFinite(nextVal)) {
                  syncSeek(nextVal);
                }
              }}
              className="h-1.5 flex-1 cursor-pointer accent-primary"
            />
            <span className="w-12 text-right font-mono text-xs text-muted-foreground">
              {formatTimecode(duration)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Button
                variant="cinema"
                size="sm"
                onClick={syncPlayPause}
                disabled={syncMutation.isPending}
                aria-label={room.is_playing ? "Pause for everyone" : "Play for everyone"}
              >
                {room.is_playing ? <Pause /> : <Play className="fill-current" />}
                {room.is_playing ? "Pause" : "Play"}
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Rewind 15 seconds"
                onClick={() => {
                  syncSeek(currentTime - 15);
                }}
              >
                <RotateCcw />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Forward 15 seconds"
                onClick={() => {
                  syncSeek(currentTime + 15);
                }}
              >
                <RotateCw />
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded bg-surface-elevated px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                <span
                  className={
                    room.is_playing
                      ? "cinema-live-dot h-2 w-2 rounded-full bg-live"
                      : "h-2 w-2 rounded-full bg-muted-foreground"
                  }
                />
                {room.is_playing ? "Synced · Playing" : "Synced · Paused"}
              </span>

              <Button
                variant="ghost"
                size="icon"
                aria-label={muted ? "Unmute" : "Mute"}
                onClick={toggleMute}
              >
                {muted ? <VolumeX /> : <Volume2 />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Fullscreen"
                onClick={enterFullscreen}
              >
                <Maximize />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl tracking-wide text-foreground">SWITCH FILM</h2>
          <p className="text-xs text-muted-foreground">
            {movie.director} · {movie.year} · {movie.genre}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {MOVIES.map((candidate) => {
            const isCurrent = candidate.id === room.movie_id;
            return (
              <button
                key={candidate.id}
                type="button"
                onClick={() => {
                  switchMovie(candidate.id);
                }}
                className={
                  isCurrent
                    ? "overflow-hidden rounded-md border-2 border-primary bg-card text-left"
                    : "overflow-hidden rounded-md border border-border bg-card text-left opacity-80 transition-opacity hover:opacity-100"
                }
              >
                <img
                  src={candidate.poster}
                  alt={candidate.title}
                  className="aspect-video w-full object-cover"
                />
                <div className="p-2">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {candidate.title}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {isCurrent ? "NOW PLAYING" : candidate.runtimeLabel}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}