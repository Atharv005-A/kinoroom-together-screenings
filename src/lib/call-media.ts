import type { CallMediaMode } from "@/lib/video-call-signaling";

export interface InitialMediaResult {
  readonly stream: MediaStream | null;
  readonly mode: CallMediaMode;
  readonly micOn: boolean;
  readonly cameraOn: boolean;
}

export function stopMediaStream(stream: MediaStream | null): void {
  if (stream === null) {
    return;
  }
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export function composeOutboundStream(
  cameraStream: MediaStream | null,
  screenStream: MediaStream | null,
): MediaStream | null {
  const tracks: Array<MediaStreamTrack> = [];
  const audioTrack = cameraStream?.getAudioTracks().at(0);
  if (audioTrack !== undefined) {
    tracks.push(audioTrack);
  }

  const screenVideo = screenStream?.getVideoTracks().at(0);
  const cameraVideo = cameraStream?.getVideoTracks().at(0);
  const videoTrack = screenVideo ?? cameraVideo;
  if (videoTrack !== undefined) {
    tracks.push(videoTrack);
  }

  if (tracks.length === 0) {
    return null;
  }
  return new MediaStream(tracks);
}

export async function acquireInitialMedia(): Promise<InitialMediaResult> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 360 } },
      audio: true,
    });
    return { stream, mode: "full", micOn: true, cameraOn: true };
  } catch {
    try {
      const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true });
      return { stream: audioOnly, mode: "audio-only", micOn: true, cameraOn: false };
    } catch {
      return { stream: null, mode: "watch-only", micOn: false, cameraOn: false };
    }
  }
}

export async function requestSingleMediaTrack(
  kind: "audio" | "video",
): Promise<MediaStreamTrack | null> {
  try {
    const constraints =
      kind === "video"
        ? { video: { width: { ideal: 640 }, height: { ideal: 360 } } }
        : { audio: true };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    const track =
      kind === "video" ? stream.getVideoTracks().at(0) : stream.getAudioTracks().at(0);
    return track ?? null;
  } catch {
    return null;
  }
}

export async function requestScreenShareStream(): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  } catch {
    return null;
  }
}