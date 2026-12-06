import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { REALTIME_SUBSCRIBE_STATES } from "@supabase/supabase-js";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Copy } from "lucide-react";
import { toast } from "sonner";

import type { ActiveViewer } from "@/components/room-chat";
import { RoomChat } from "@/components/room-chat";
import { SyncedPlayer } from "@/components/synced-player";
import { VideoCallPanel } from "@/components/video-call-panel";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getMovieById } from "@/lib/movies";
import { fetchRoomByCode } from "@/lib/rooms-api";
import { normalizeRoomCode, readStoredViewerName } from "@/lib/room-utils";

export const Route = createFileRoute("/room/$code")({
  head: ({ params }) => {
    const cleanCode = normalizeRoomCode(params.code);
    return {
      meta: [
        { title: `Room ${cleanCode} — KinoRoom` },
        {
          name: "description",
          content: `Join shared screening room ${cleanCode} on KinoRoom for synchronized movie streaming and live chat.`,
        },
        { property: "og:title", content: `Room ${cleanCode} — KinoRoom` },
        {
          property: "og:description",
          content: `Join shared screening room ${cleanCode} on KinoRoom for synchronized movie streaming and live chat.`,
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: ScreeningRoomPage,
});

function ScreeningRoomPage(): ReactElement {
  const { code } = Route.useParams();
  const normalizedCode = normalizeRoomCode(code);
  const queryClient = useQueryClient();
  const [viewerName, setViewerName] = useState("Guest");
  const [activeViewers, setActiveViewers] = useState<Array<ActiveViewer>>([]);
  const viewerIdRef = useRef(`viewer-${Math.random().toString(36).slice(2, 10)}`);

  useEffect(() => {
    setViewerName(readStoredViewerName());
  }, []);

  const roomQuery = useQuery({
    queryKey: ["watch-room", normalizedCode],
    queryFn: () => fetchRoomByCode(normalizedCode),
  });

  const roomId = roomQuery.data?.id ?? null;

  useEffect(() => {
    if (roomId === null) {
      return () => {};
    }
    const channelName = `watch-room-${roomId}-${Math.random().toString(36).slice(2)}`;
    const syncChannel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "watch_rooms",
          filter: `id=eq.${roomId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["watch-room", normalizedCode] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(syncChannel);
    };
  }, [normalizedCode, queryClient, roomId]);

  useEffect(() => {
    if (roomId === null) {
      return () => {};
    }
    const viewerId = viewerIdRef.current;
    const presenceChannel = supabase.channel(`presence-room-${roomId}`, {
      config: { presence: { key: viewerId } },
    });

    const refreshPresence = (): void => {
      const state = presenceChannel.presenceState<{ viewerId: string; name: string }>();
      const viewers: Array<ActiveViewer> = [];
      for (const entries of Object.values(state)) {
        const latest = entries.at(-1);
        if (latest !== undefined) {
          viewers.push({ viewerId: latest.viewerId, name: latest.name });
        }
      }
      setActiveViewers(viewers);
    };

    presenceChannel
      .on("presence", { event: "sync" }, refreshPresence)
      .subscribe((status) => {
        if (status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) {
          void presenceChannel.track({ viewerId, name: viewerName });
        }
      });

    return () => {
      void supabase.removeChannel(presenceChannel);
    };
  }, [roomId, viewerName]);

  const copyInviteLink = (): void => {
    const shareUrl = `${window.location.origin}/room/${normalizedCode}`;
    const runCopy = async (): Promise<void> => {
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast.success(`Invite link for room ${normalizedCode} copied.`);
      } catch {
        toast.error("Could not copy invite link.");
      }
    };
    void runCopy();
  };

  if (roomQuery.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        Entering screening room {normalizedCode}...
      </div>
    );
  }

  const room = roomQuery.data;
  if (room === null || room === undefined) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <h1 className="font-display text-5xl tracking-wide text-foreground">ROOM NOT FOUND</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          No screening room matches code <span className="font-mono text-primary">{normalizedCode}</span>.
        </p>
        <Button asChild variant="cinema">
          <Link to="/">Back to Lobby</Link>
        </Button>
      </div>
    );
  }

  const movie = getMovieById(room.movie_id);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="sm">
              <Link to="/">
                <ArrowLeft />
                Lobby
              </Link>
            </Button>
            <div>
              <h1 className="font-display text-2xl tracking-wide leading-none">{room.title}</h1>
              <p className="text-xs text-muted-foreground">
                {movie.title} · Hosted by {room.host_name}
              </p>
            </div>
          </div>

          <Button variant="outline" size="sm" onClick={copyInviteLink}>
            <Copy />
            <span className="font-mono tracking-wider">{room.code}</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <VideoCallPanel roomId={room.id} peerId={viewerIdRef.current} viewerName={viewerName} />
          <SyncedPlayer room={room} />
        </div>
        <RoomChat
          roomId={room.id}
          viewerName={viewerName}
          onViewerNameChange={setViewerName}
          activeViewers={activeViewers}
        />
      </main>
    </div>
  );
}