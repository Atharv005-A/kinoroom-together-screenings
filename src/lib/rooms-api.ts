import type { Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { generateRoomCode, normalizeRoomCode } from "@/lib/room-utils";

export type WatchRoom = Tables<"watch_rooms">;
export type RoomMessage = Tables<"room_messages">;

export interface CreateRoomInput {
  readonly title: string;
  readonly movieId: string;
  readonly hostName: string;
}

export interface PlaybackSyncInput {
  readonly isPlaying: boolean;
  readonly playbackSeconds: number;
  readonly movieId?: string;
}

export async function fetchRecentRooms(): Promise<Array<WatchRoom>> {
  const { data, error } = await supabase
    .from("watch_rooms")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(8);

  if (error !== null) {
    throw new Error(error.message);
  }
  return data;
}

export async function fetchRoomByCode(rawCode: string): Promise<WatchRoom | null> {
  const code = normalizeRoomCode(rawCode);
  if (code.length < 4) {
    return null;
  }

  const { data, error } = await supabase
    .from("watch_rooms")
    .select("*")
    .eq("code", code)
    .maybeSingle();

  if (error !== null) {
    throw new Error(error.message);
  }
  return data;
}

export async function createWatchRoom(input: CreateRoomInput): Promise<WatchRoom> {
  const cleanTitle = input.title.trim().slice(0, 80);
  const cleanHost = input.hostName.trim().slice(0, 40);

  if (cleanTitle.length === 0) {
    throw new Error("Enter a screening room title.");
  }
  if (cleanHost.length === 0) {
    throw new Error("Enter your display name.");
  }

  const code = generateRoomCode(6);
  const { data, error } = await supabase
    .from("watch_rooms")
    .insert({
      code,
      title: cleanTitle,
      movie_id: input.movieId,
      host_name: cleanHost,
      is_playing: false,
      playback_seconds: 0,
      playback_updated_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error !== null) {
    throw new Error(error.message);
  }
  return data;
}

export async function updateRoomPlayback(
  roomId: string,
  sync: PlaybackSyncInput,
): Promise<WatchRoom> {
  const safeSeconds = Number.isFinite(sync.playbackSeconds)
    ? Math.max(0, sync.playbackSeconds)
    : 0;

  const updatedAt = new Date().toISOString();
  const payload =
    sync.movieId === undefined
      ? {
          is_playing: sync.isPlaying,
          playback_seconds: safeSeconds,
          playback_updated_at: updatedAt,
        }
      : {
          is_playing: sync.isPlaying,
          playback_seconds: safeSeconds,
          playback_updated_at: updatedAt,
          movie_id: sync.movieId,
        };

  const { data, error } = await supabase
    .from("watch_rooms")
    .update(payload)
    .eq("id", roomId)
    .select("*")
    .single();

  if (error !== null) {
    throw new Error(error.message);
  }
  return data;
}

export async function fetchRoomMessages(roomId: string): Promise<Array<RoomMessage>> {
  const { data, error } = await supabase
    .from("room_messages")
    .select("*")
    .eq("room_id", roomId)
    .order("created_at", { ascending: true })
    .limit(100);

  if (error !== null) {
    throw new Error(error.message);
  }
  return data;
}

export async function sendRoomMessage(
  roomId: string,
  senderName: string,
  body: string,
): Promise<RoomMessage> {
  const cleanSender = senderName.trim().slice(0, 40);
  const cleanBody = body.trim().slice(0, 500);

  if (cleanSender.length === 0) {
    throw new Error("Display name is required.");
  }
  if (cleanBody.length === 0) {
    throw new Error("Message cannot be empty.");
  }

  const { data, error } = await supabase
    .from("room_messages")
    .insert({
      room_id: roomId,
      sender_name: cleanSender,
      body: cleanBody,
    })
    .select("*")
    .single();

  if (error !== null) {
    throw new Error(error.message);
  }
  return data;
}