CREATE TABLE public.watch_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (char_length(code) BETWEEN 4 AND 12),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 80),
  movie_id TEXT NOT NULL CHECK (char_length(trim(movie_id)) BETWEEN 1 AND 64),
  host_name TEXT NOT NULL CHECK (char_length(trim(host_name)) BETWEEN 1 AND 40),
  is_playing BOOLEAN NOT NULL DEFAULT false,
  playback_seconds DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (playback_seconds >= 0),
  playback_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.watch_rooms TO anon, authenticated;
GRANT ALL ON public.watch_rooms TO service_role;

ALTER TABLE public.watch_rooms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view screening rooms"
  ON public.watch_rooms
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Anyone can create screening rooms"
  ON public.watch_rooms
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(code) BETWEEN 4 AND 12
    AND char_length(trim(title)) BETWEEN 1 AND 80
    AND char_length(trim(host_name)) BETWEEN 1 AND 40
  );

CREATE POLICY "Anyone can sync room playback"
  ON public.watch_rooms
  FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (
    playback_seconds >= 0
    AND char_length(trim(movie_id)) BETWEEN 1 AND 64
  );

CREATE INDEX watch_rooms_created_at_idx ON public.watch_rooms (created_at DESC);

CREATE OR REPLACE FUNCTION public.touch_watch_rooms_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_watch_rooms_updated_at
  BEFORE UPDATE ON public.watch_rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_watch_rooms_updated_at();

CREATE TABLE public.room_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.watch_rooms(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL CHECK (char_length(trim(sender_name)) BETWEEN 1 AND 40),
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.room_messages TO anon, authenticated;
GRANT ALL ON public.room_messages TO service_role;

ALTER TABLE public.room_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read room chat messages"
  ON public.room_messages
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Anyone can post room chat messages"
  ON public.room_messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(sender_name)) BETWEEN 1 AND 40
    AND char_length(trim(body)) BETWEEN 1 AND 500
  );

CREATE INDEX room_messages_room_created_idx ON public.room_messages (room_id, created_at ASC);

ALTER PUBLICATION supabase_realtime ADD TABLE public.watch_rooms, public.room_messages;