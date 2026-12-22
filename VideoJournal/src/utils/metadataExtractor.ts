/**
 * Extracts metadata from a recorded video file/blob.
 */

import type { VideoMetadata, VideoMetadataSubmission } from "../types/activityTypes";

/**
 * Get video dimensions from a video element (after loading metadata).
 */
function getVideoResolution(video: HTMLVideoElement): string {
  const w = video.videoWidth || 0;
  const h = video.videoHeight || 0;
  if (h <= 360) return "360p";
  if (h <= 480) return "480p";
  if (h <= 720) return "720p";
  if (h <= 1080) return "1080p";
  return `${w}x${h}`;
}

/**
 * Extract metadata from a recorded video blob.
 * Resolves with duration, resolution, file size, and timestamp.
 */
export function extractMetadata(blob: Blob): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement("video");
    video.preload = "metadata";

    const cleanup = () => {
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("error", onError);
      URL.revokeObjectURL(url);
    };

    const onLoaded = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const resolution = getVideoResolution(video);
      const w = video.videoWidth || 0;
      const h = video.videoHeight || 0;
      cleanup();
      resolve({
        duration,
        resolution,
        fileSize: blob.size,
        timestamp: Date.now(),
        mimeType: blob.type || undefined,
        ...(w > 0 && h > 0 ? { width: w, height: h } : {}),
      });
    };

    const onError = () => {
      cleanup();
      resolve({
        duration: 0,
        resolution: "unknown",
        fileSize: blob.size,
        timestamp: Date.now(),
        mimeType: blob.type || undefined,
      });
    };

    video.addEventListener("loadedmetadata", onLoaded);
    video.addEventListener("error", onError);
    video.src = url;
  });
}

/**
 * Format metadata for activity response (string values).
 */
export function formatMetadataForSubmission(meta: VideoMetadata): VideoMetadataSubmission {
  return {
    duration: String(meta.duration.toFixed(2)),
    resolution: meta.resolution,
    fileSize: String(meta.fileSize),
    timestamp: String(meta.timestamp),
    ...(meta.mimeType && { mimeType: meta.mimeType }),
  };
}
