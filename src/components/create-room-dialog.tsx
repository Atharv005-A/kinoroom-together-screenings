import type { ReactElement } from "react";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MOVIES, getMovieById } from "@/lib/movies";
import { createWatchRoom } from "@/lib/rooms-api";
import { readStoredViewerName, saveStoredViewerName } from "@/lib/room-utils";

export interface CreateRoomDialogProps {
  readonly open: boolean;
  readonly initialMovieId: string;
  readonly onOpenChange: (open: boolean) => void;
}

export function CreateRoomDialog({
  open,
  initialMovieId,
  onOpenChange,
}: CreateRoomDialogProps): ReactElement {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [movieId, setMovieId] = useState(initialMovieId);
  const [title, setTitle] = useState("");
  const [hostName, setHostName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const selectedMovie = getMovieById(initialMovieId);
    setMovieId(selectedMovie.id);
    setTitle(`${selectedMovie.title} Screening`);
    setHostName(readStoredViewerName());
    setFormError(null);
  }, [open, initialMovieId]);

  const createMutation = useMutation({
    mutationFn: createWatchRoom,
    onSuccess: (room) => {
      void queryClient.invalidateQueries({ queryKey: ["watch-rooms"] });
      onOpenChange(false);
      toast.success(`Screening room ${room.code} is live.`);
      void navigate({ to: "/room/$code", params: { code: room.code } });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "Could not create screening room.");
    },
  });

  const submitRoom = (): void => {
    const cleanTitle = title.trim();
    const cleanName = hostName.trim();
    if (cleanTitle.length === 0) {
      setFormError("Give your screening room a title.");
      return;
    }
    if (cleanName.length === 0) {
      setFormError("Enter the display name other viewers will see.");
      return;
    }
    setFormError(null);
    const savedName = saveStoredViewerName(cleanName);
    createMutation.mutate({ title: cleanTitle, movieId, hostName: savedName });
  };

  const selectedMovie = getMovieById(movieId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card text-foreground sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl tracking-wide">
            OPEN A SCREENING ROOM
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Pick a film and share the room code to watch in lockstep with friends.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitRoom();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="room-movie">Featured Film</Label>
            <div className="grid grid-cols-2 gap-2">
              {MOVIES.map((movie) => {
                const isSelected = movie.id === movieId;
                return (
                  <button
                    key={movie.id}
                    type="button"
                    onClick={() => {
                      setMovieId(movie.id);
                      setTitle(`${movie.title} Screening`);
                    }}
                    className={
                      isSelected
                        ? "group relative overflow-hidden rounded-md border-2 border-primary text-left"
                        : "group relative overflow-hidden rounded-md border border-border text-left opacity-80 transition-opacity hover:opacity-100"
                    }
                  >
                    <img
                      src={movie.poster}
                      alt={movie.title}
                      className="aspect-video w-full object-cover"
                    />
                    <div className="cinema-poster-scrim absolute inset-0 flex items-end p-2">
                      <span className="truncate text-xs font-semibold text-foreground">
                        {movie.title}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              Selected: {selectedMovie.title} ({selectedMovie.runtimeLabel})
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="room-title">Room Title</Label>
            <Input
              id="room-title"
              value={title}
              maxLength={80}
              onChange={(event) => {
                setTitle(event.target.value);
              }}
              placeholder="Friday Night Screening"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="host-name">Your Display Name</Label>
            <Input
              id="host-name"
              value={hostName}
              maxLength={40}
              onChange={(event) => {
                setHostName(event.target.value);
              }}
              placeholder="Alex"
            />
          </div>

          {formError === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="cinema" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Opening..." : "Open Room"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}