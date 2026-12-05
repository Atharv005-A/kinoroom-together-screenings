import type { ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { getMovieById } from "@/lib/movies";
import { fetchRoomByCode } from "@/lib/rooms-api";
import { normalizeRoomCode } from "@/lib/room-utils";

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

  const roomQuery = useQuery({
    queryKey: ["watch-room", normalizedCode],
    queryFn: () => fetchRoomByCode(normalizedCode),
  });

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

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <video
            src={movie.streamUrl}
            poster={movie.poster}
            controls
            playsInline
            className="aspect-video w-full bg-background"
          />
        </div>
      </main>
    </div>
  );
}