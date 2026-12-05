import type { ReactElement } from "react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Play, Radio } from "lucide-react";

import cinemaHero from "@/assets/cinema-hero.jpg";
import { CreateRoomDialog } from "@/components/create-room-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FEATURED_MOVIE, MOVIES, getMovieById } from "@/lib/movies";
import { fetchRecentRooms } from "@/lib/rooms-api";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/room-utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KinoRoom — Watch Movies Together" },
      {
        name: "description",
        content:
          "Open a private cinema screening room, sync every play and seek in real time, and chat live while the film rolls.",
      },
      { property: "og:title", content: "KinoRoom — Watch Movies Together" },
      {
        property: "og:description",
        content:
          "Open a private cinema screening room, sync every play and seek in real time, and chat live while the film rolls.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index(): ReactElement {
  const navigate = useNavigate();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedMovieId, setSelectedMovieId] = useState(FEATURED_MOVIE.id);
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);

  const roomsQuery = useQuery({
    queryKey: ["watch-rooms"],
    queryFn: fetchRecentRooms,
    refetchInterval: 15_000,
  });

  const openCreateDialog = (movieId: string): void => {
    setSelectedMovieId(movieId);
    setDialogOpen(true);
  };

  const submitJoinCode = (): void => {
    const normalized = normalizeRoomCode(joinCode);
    if (!isValidRoomCode(normalized)) {
      setJoinError("Enter a 4 to 12 character room code.");
      return;
    }
    setJoinError(null);
    void navigate({ to: "/room/$code", params: { code: normalized } });
  };

  const activeRooms = roomsQuery.data ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="absolute inset-x-0 top-0 z-20 mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link to="/" className="font-display text-3xl tracking-wider text-foreground">
          KINOROOM
        </Link>
        <Button
          variant="cinema"
          size="sm"
          onClick={() => {
            openCreateDialog(FEATURED_MOVIE.id);
          }}
        >
          Start Screening
        </Button>
      </header>

      <section className="relative flex min-h-[74vh] items-end overflow-hidden pb-14 pt-28 sm:min-h-[82vh] sm:pb-20">
        <img
          src={cinemaHero}
          alt="Dark screening room illuminated by a warm cinema projector beam"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="cinema-hero-scrim absolute inset-0" />

        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6">
          <p className="font-mono text-xs uppercase tracking-[0.28em] text-primary">
            Shared Screening Rooms
          </p>
          <h1 className="mt-3 max-w-2xl font-display text-6xl leading-[0.94] tracking-wide text-foreground sm:text-7xl lg:text-8xl">
            WATCH TOGETHER. FRAME FOR FRAME.
          </h1>
          <p className="mt-4 max-w-xl text-base text-muted-foreground sm:text-lg">
            Pick a film, share a six-letter room code, and keep every pause, rewind, and reaction
            in sync across every screen.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              variant="cinema"
              size="lg"
              onClick={() => {
                openCreateDialog(FEATURED_MOVIE.id);
              }}
            >
              <Play className="fill-current" />
              Start a Screening
            </Button>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitJoinCode();
              }}
              className="flex w-full gap-2 sm:w-auto"
            >
              <Input
                value={joinCode}
                maxLength={12}
                aria-label="Screening room code"
                onChange={(event) => {
                  setJoinCode(event.target.value.toUpperCase());
                  if (joinError !== null) {
                    setJoinError(null);
                  }
                }}
                placeholder="Enter room code"
                className="h-10 bg-background/75 font-mono uppercase tracking-widest backdrop-blur-sm sm:w-48"
              />
              <Button type="submit" variant="heroOutline" size="lg" className="px-5">
                Join
              </Button>
            </form>
          </div>

          {joinError === null ? null : (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {joinError}
            </p>
          )}
        </div>
      </section>

      <main>
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-4xl tracking-wide sm:text-5xl">NOW SHOWING</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Open-cinema streams ready to screen together instantly.
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
            {MOVIES.map((movie) => (
              <article
                key={movie.id}
                className="group overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/50"
              >
                <div className="relative aspect-video overflow-hidden bg-surface-elevated">
                  <img
                    src={movie.poster}
                    alt={movie.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="cinema-poster-scrim absolute inset-0" />
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
                    <div>
                      <p className="font-mono text-xs text-primary">
                        {movie.year} · {movie.genre} · {movie.runtimeLabel}
                      </p>
                      <h3 className="mt-1 font-display text-3xl tracking-wide text-foreground">
                        {movie.title}
                      </h3>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                  <p className="text-sm text-muted-foreground">{movie.synopsis}</p>
                  <Button
                    variant="secondary"
                    className="shrink-0"
                    onClick={() => {
                      openCreateDialog(movie.id);
                    }}
                  >
                    Screen Film
                    <ArrowRight />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="border-t border-border bg-card/50">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-4xl tracking-wide sm:text-5xl">
                  OPEN SCREENING ROOMS
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Jump straight into a live screening or host your own.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  openCreateDialog(FEATURED_MOVIE.id);
                }}
              >
                Host New Room
              </Button>
            </div>

            {roomsQuery.isPending ? (
              <p className="mt-8 text-sm text-muted-foreground">Loading active rooms...</p>
            ) : activeRooms.length === 0 ? (
              <p className="mt-8 text-sm text-muted-foreground">
                No rooms are screening yet — open the first room above to invite friends.
              </p>
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
                {activeRooms.map((room) => {
                  const movie = getMovieById(room.movie_id);
                  return (
                    <Link
                      key={room.id}
                      to="/room/$code"
                      params={{ code: room.code }}
                      className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/60"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={
                              room.is_playing
                                ? "cinema-live-dot h-2 w-2 shrink-0 rounded-full bg-live"
                                : "h-2 w-2 shrink-0 rounded-full bg-muted-foreground"
                            }
                          />
                          <span className="truncate font-semibold text-foreground">
                            {room.title}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {movie.title} · Hosted by {room.host_name}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <span className="rounded bg-surface-elevated px-2.5 py-1 font-mono text-xs tracking-wider text-primary">
                          {room.code}
                        </span>
                        <Radio className="size-4 text-muted-foreground" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      <CreateRoomDialog
        open={dialogOpen}
        initialMovieId={selectedMovieId}
        onOpenChange={setDialogOpen}
      />
    </div>
  );
}
