/**
 * Maps activity config + extracted blob metadata into the initiate-upload `metadata` body.
 * Video fields use API keys: `size`, `duration`, `codec`, `bitrate`, `frameRate`, `width`, `height`
 * (plus `contentType` for the upload session).
 */

import type { ActivityConfig, VideoMetadata } from "../types/activityTypes";

/** Common dashboard heights (px) → pixel dimensions (width × height). */
const RESOLUTION_TO_DIMS: Record<number, { width: number; height: number }> = {
  240: { width: 426, height: 240 },
  360: { width: 640, height: 360 },
  480: { width: 854, height: 480 },
  540: { width: 960, height: 540 },
  720: { width: 1280, height: 720 },
  1080: { width: 1920, height: 1080 },
  1440: { width: 2560, height: 1440 },
  2160: { width: 3840, height: 2160 },
};

function parseResolutionHeight(resolution: number | undefined): { width?: number; height?: number } {
  if (typeof resolution !== "number" || !Number.isFinite(resolution) || resolution <= 0) return {};
  const fromLabel = RESOLUTION_TO_DIMS[resolution];
  if (fromLabel) return fromLabel;
  return { width: Math.round((resolution * 16) / 9), height: resolution };
}

/**
 * Target bitrate in bits per second from Mbps (matches typical API samples, e.g. 6_000_000 for 6 Mbps).
 */
export function parseBitrateToBps(maxBitrateMbps: number | undefined): number | undefined {
  if (typeof maxBitrateMbps !== "number" || !Number.isFinite(maxBitrateMbps) || maxBitrateMbps <= 0) {
    return undefined;
  }
  return Math.round(maxBitrateMbps * 1_000_000);
}

function inferCodecFromMime(mime: string): string | undefined {
  const m = mime.toLowerCase();
  const codecs = /codecs=["']?([^"';,\s]+)/i.exec(m);
  if (codecs) {
    const c = codecs[1];
    if (/vp9/i.test(c)) return "vp9";
    if (/vp8/i.test(c)) return "vp8";
    if (/avc1|h264/i.test(c)) return "h264";
  }
  if (m.includes("webm")) return "vp8";
  if (m.includes("mp4") || m.includes("quicktime") || m.includes("mpeg")) return "h264";
  return undefined;
}

export interface BuildUploadInitMetadataInput {
  config: ActivityConfig;
  contentType: string;
  /** Total upload size in bytes (sent to API as `metadata.size`). */
  fileSizeBytes: number;
  extracted: VideoMetadata | null;
  recorderDurationSeconds: number;
}

/** Initiate-upload `metadata` body — matches video/upload/initiate contract. */
export type UploadInitApiMetadata = {
  contentType: string;
  size: number;
  duration: number;
  codec?: string;
  bitrate?: number;
  frameRate?: number;
  height?: number;
  width?: number;
  [key: string]: string | number | undefined;
};

/**
 * Prefer measured width/height from the blob; fall back to activity resolution height.
 */
export function buildUploadInitMetadata(input: BuildUploadInitMetadataInput): UploadInitApiMetadata {
  const { config, contentType, fileSizeBytes, extracted, recorderDurationSeconds } = input;

  const duration =
    extracted && Number.isFinite(extracted.duration) && extracted.duration > 0
      ? extracted.duration
      : Math.max(0, recorderDurationSeconds);

  const fromConfigDims = parseResolutionHeight(config.resolution);
  const width =
    extracted && extracted.width && extracted.width > 0 ? extracted.width : fromConfigDims.width;
  const height =
    extracted && extracted.height && extracted.height > 0 ? extracted.height : fromConfigDims.height;

  const bitrate =
    extracted && typeof extracted.bitrate === "number" && Number.isFinite(extracted.bitrate)
      ? extracted.bitrate
      : parseBitrateToBps(config.maxBitrateMbps);
  const codec =
    extracted && typeof extracted.codec === "string" && extracted.codec.trim()
      ? extracted.codec.trim()
      : inferCodecFromMime(contentType);

  const frameRateFromExtracted =
    extracted && typeof extracted.frameRate === "number" && Number.isFinite(extracted.frameRate)
      ? extracted.frameRate
      : undefined;
  const frameRate =
    frameRateFromExtracted ??
    (config.frameRate !== undefined && Number.isFinite(config.frameRate) ? config.frameRate : undefined);

  const out: UploadInitApiMetadata = {
    contentType,
    size: fileSizeBytes,
    duration,
  };

  if (codec !== undefined) out.codec = codec;
  if (bitrate !== undefined) out.bitrate = bitrate;
  if (frameRate !== undefined) out.frameRate = frameRate;
  if (width !== undefined) out.width = width;
  if (height !== undefined) out.height = height;

  return out;
}
