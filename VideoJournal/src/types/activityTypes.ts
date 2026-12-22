import { getUploadApiUrlFromEnv, getUploadAuthCredentialFromEnv } from "../config/uploadApiEnv";

/**
 * Activity settings from LAMP dashboard (activity.settings).
 * Matches dashboard payload: maxDurationInSec, resolution, maxBitrateMbps, frameRate, metadataCapture.
 * `resolution` is a height in pixels (e.g. 720). `maxBitrateMbps` is a number in Mbps (e.g. 2).
 */
export interface ActivityConfig {
  maxDurationInSec?: number;
  resolution?: number;
  maxBitrateMbps?: number;
  frameRate?: number;
  /** When true, extract and submit duration, resolution, fileSize, timestamp (default: true) */
  metadataCapture?: boolean;
  language?: string;
  participantId?: string;
}

/**
 * Resolution constraints for MediaRecorder.
 */
export interface ResolutionConstraints {
  width: number;
  height: number;
}

/**
 * Video metadata extracted after recording.
 */
export interface VideoMetadata {
  duration: number;
  resolution: string;
  fileSize: number;
  timestamp: number;
  mimeType?: string;
  /** From HTMLVideoElement.videoWidth / videoHeight when available */
  width?: number;
  height?: number;
  /** When set (e.g. future probe), passed through to upload initiate `metadata.codec`. */
  codec?: string;
  bitrate?: number;
  frameRate?: number;
}

/**
 * Part URL from backend (initiate-upload response).
 */
export interface PartUrlItem {
  partNumber: number;
  url: string;
}

/** Inclusive byte indices for one multipart PUT; use `Blob.slice(start, end + 1)`. */
export interface UploadPartByteRange {
  start: number;
  end: number;
}

/** Presigned PUT URL for one byte range; `expiresAt` is per-part Unix epoch ms for that URL. */
export interface UploadPartDescriptor {
  partNumber: number;
  range: UploadPartByteRange;
  presignedUrl: string;
  /** When this part's presigned URL becomes invalid (epoch ms). Omitted by older servers — client falls back to 403 refresh only. */
  expiresAt?: number;
}

/**
 * Upload session response from backend.
 * Backend may return partUrls array (pre-signed URLs for each part) or getPartUrl.
 */
export interface UploadSessionResponse {
  id: string;
  partDescriptors: UploadPartDescriptor[];
}

/** Metadata shape for activity response (required keys + optional extras). */
export interface VideoMetadataSubmission {
  duration: string;
  resolution: string;
  fileSize: string;
  timestamp: string;
  [key: string]: string;
}

/**
 * Activity response payload submitted to LAMP.
 */
export interface ActivityResponsePayload {
  videoKey: string;
  metadata: VideoMetadataSubmission;
}

/**
 * LAMP activity event submission shape (postMessage).
 */
export interface LAMPActivitySubmission {
  static_data: ActivityResponsePayload & { is_favorite?: boolean };
  timestamp: number;
  done?: boolean;
  clickBack?: boolean;
  forward?: boolean;
}

/**
 * Activity object from the dashboard iframe message (camelCase).
 * `settings` holds recorder options; other fields are passed through for typing only.
 */
export interface ActivityMessageActivity {
  id?: string;
  spec?: string;
  name?: string;
  description?: string;
  photo?: unknown;
  visualSettings?: unknown;
  showFeed?: boolean;
  schedule?: unknown[];
  settings?: ActivityConfig;
  category?: string[];
  streak?: {
    streak?: boolean;
    streakTitle?: string;
    streakDesc?: string;
  };
}

/**
 * Message data received from dashboard when loading activity.
 * Primary shape is camelCase (`participantId`, `uploadAuthorization`, `isFavorite`).
 * LAMP dashboard embed sends **`participant`** (id string) — see `EmbeddedActivity` `postMessage` settings.
 * Legacy snake_case keys are still accepted where noted.
 */
export interface ActivityMessageData {
  activity?: ActivityMessageActivity;
  /** Participant id from host (preferred when set explicitly). */
  participantId?: string;
  /** @deprecated Prefer `participantId`. */
  participant_id?: string;
  /**
   * LAMP dashboard: `participant` is the study participant id (same as `participantId` once resolved).
   */
  participant?: string | { id?: string };
  /**
   * Optional upload API origin override from the host (no trailing slash).
   * Default URL comes from VideoJournal `REACT_APP_UPLOAD_API_URL` at activity build time.
   */
  uploadApiBaseUrl?: string;
  /**
   * Full `Authorization` value for upload API: raw base64 (`user:pass` encoded) or full `Basic …` string.
   * Also settable via `REACT_APP_UPLOAD_AUTH_HEADER` on the activity build or dashboard postMessage.
   */
  uploadAuthorization?: string;
  /** @deprecated Prefer `uploadAuthorization`. */
  upload_authorization?: string;
  /** Alias for `uploadAuthorization` (some hosts use this name). */
  uploadAuthHeader?: string;
  configuration?: {
    language?: string;
  };
  noBack?: boolean;
  autoCorrect?: boolean;
  isFavorite?: boolean;
  /** @deprecated Prefer `isFavorite`. */
  is_favorite?: boolean;
  forward?: boolean;
}

function idFromParticipantField(value: ActivityMessageData["participant"]): string | undefined {
  if (value == null) return undefined;
  if (typeof value === "string") {
    const t = value.trim();
    return t || undefined;
  }
  if (typeof value === "object") {
    const id = (value as { id?: unknown }).id;
    if (typeof id === "string" && id.trim()) return id.trim();
  }
  return undefined;
}

/** Resolve participant id: explicit ids first, then LAMP dashboard `participant`. */
export function getMessageParticipantId(data: ActivityMessageData | null | undefined): string | undefined {
  if (!data) return undefined;
  return data.participantId ?? data.participant_id ?? idFromParticipantField(data.participant);
}

/** Resolve upload API base: host `uploadApiBaseUrl` if set, else activity `.env` at build time. */
export function getMessageUploadApiBaseUrl(data: ActivityMessageData | null | undefined): string | undefined {
  const fromData = data?.uploadApiBaseUrl;
  if (typeof fromData === "string") {
    const t = fromData.trim();
    if (t) return t.replace(/\/$/, "");
  }
  const fromEnv = getUploadApiUrlFromEnv();
  return fromEnv || undefined;
}

/** Resolve upload auth credential: message fields, then activity `REACT_APP_UPLOAD_AUTH_HEADER` (CRA-inlined). */
export function getMessageUploadAuthorization(data: ActivityMessageData | null | undefined): string | undefined {
  const fromData = data?.uploadAuthorization ?? data?.upload_authorization ?? data?.uploadAuthHeader;
  if (typeof fromData === "string") {
    const t = fromData.trim();
    if (t) return t;
  }
  const fromEnv = getUploadAuthCredentialFromEnv();
  if (fromEnv) return fromEnv;
  return undefined;
}

/** Resolve favorite flag: camelCase first, then legacy snake_case. */
export function getMessageIsFavorite(data: ActivityMessageData | null | undefined): boolean {
  const v = data?.isFavorite ?? data?.is_favorite;
  return Boolean(v);
}
