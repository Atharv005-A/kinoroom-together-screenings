import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, Users } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { fetchRoomMessages, sendRoomMessage } from "@/lib/rooms-api";
import { saveStoredViewerName } from "@/lib/room-utils";

export interface ActiveViewer {
  readonly viewerId: string;
  readonly name: string;
}

export interface RoomChatProps {
  readonly roomId: string;
  readonly viewerName: string;
  readonly onViewerNameChange: (name: string) => void;
  readonly activeViewers: ReadonlyArray<ActiveViewer>;
}

export function RoomChat({
  roomId,
  viewerName,
  onViewerNameChange,
  activeViewers,
}: RoomChatProps): ReactElement {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(viewerName);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setNameInput(viewerName);
  }, [viewerName]);

  const messagesQuery = useQuery({
    queryKey: ["room-messages", roomId],
    queryFn: () => fetchRoomMessages(roomId),
  });

  useEffect(() => {
    const channelName = `room-messages-${roomId}-${Math.random().toString(36).slice(2)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "room_messages",
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["room-messages", roomId] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, roomId]);

  const messages = messagesQuery.data ?? [];

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const sendMutation = useMutation({
    mutationFn: (body: string) => sendRoomMessage(roomId, viewerName, body),
    onSuccess: () => {
      setDraft("");
      void queryClient.invalidateQueries({ queryKey: ["room-messages", roomId] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not send message.");
    },
  });

  const submitMessage = (): void => {
    const trimmed = draft.trim();
    if (trimmed.length === 0) {
      return;
    }
    sendMutation.mutate(trimmed);
  };

  const commitName = (): void => {
    const saved = saveStoredViewerName(nameInput);
    onViewerNameChange(saved);
    setNameInput(saved);
    setEditingName(false);
  };

  return (
    <aside className="flex h-[520px] flex-col overflow-hidden rounded-lg border border-border bg-card lg:h-[calc(100vh-8.5rem)] lg:max-h-[760px]">
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground">
            <Users className="size-4 text-primary" />
            <span>Watching Now ({activeViewers.length})</span>
          </div>

          {editingName ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                commitName();
              }}
              className="flex items-center gap-1"
            >
              <Input
                value={nameInput}
                maxLength={40}
                aria-label="Your display name"
                onChange={(event) => {
                  setNameInput(event.target.value);
                }}
                className="h-7 w-28 px-2 text-xs"
              />
              <Button type="submit" size="sm" variant="secondary" className="h-7 px-2 text-xs">
                Save
              </Button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditingName(true);
              }}
              className="truncate text-xs text-primary hover:underline"
            >
              {viewerName}
            </button>
          )}
        </div>

        {activeViewers.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {activeViewers.map((viewer) => (
              <span
                key={viewer.viewerId}
                className="rounded bg-surface-elevated px-2 py-0.5 text-xs text-muted-foreground"
              >
                {viewer.name}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messagesQuery.isPending ? (
          <p className="text-xs text-muted-foreground">Loading room chat...</p>
        ) : messages.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No messages yet. Say hello while everyone settles in.
          </p>
        ) : (
          messages.map((message) => {
            const sentTime = new Date(message.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });
            return (
              <div key={message.id} className="space-y-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-primary">{message.sender_name}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">{sentTime}</span>
                </div>
                <p className="break-words text-sm text-foreground">{message.body}</p>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitMessage();
        }}
        className="flex gap-2 border-t border-border p-3"
      >
        <Input
          value={draft}
          maxLength={500}
          aria-label="Send a room message"
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          placeholder="Write a live reaction..."
          className="h-9 bg-background text-sm"
        />
        <Button
          type="submit"
          variant="cinema"
          size="icon"
          aria-label="Send message"
          disabled={sendMutation.isPending || draft.trim().length === 0}
        >
          <Send />
        </Button>
      </form>
    </aside>
  );
}