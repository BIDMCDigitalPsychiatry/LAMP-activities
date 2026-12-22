/**
 * Requests an upload session from the backend.
 * Uses POST …/initiate; body is `{ metadata }` — `metadata` includes `contentType`,
 * `size`, `duration`, and optional `codec`, `bitrate`, `frameRate`, `width`, `height`.
 * Response `parts[]`: `{ partNumber, range | byteRange: { start, end }, presignedUrl, expiresAt? | presignedUrlExpiration? }`
 * (inclusive byte range; per-part URL expiry; `byteRange` is accepted as an API alias for `range`).
 * No AWS credentials in frontend — all URLs are backend-generated.
 *
 * Basic `Authorization` on initiate / complete / abort when calling the real API.
 *
 * Hosts may set `globalThis.VIDEO_UPLOAD_SERVICE_CONFIG` (`base`, `authorization`) — see `config/videoUploadServiceConfig.ts`.
 * Per-session `uploadApiBaseUrl` on `CreateSessionParams` (optional host override) is next, then `REACT_APP_UPLOAD_API_URL`.
 */

import type { UploadPartDescriptor, UploadSessionResponse } from "../types/activityTypes";
import type { UploadInitApiMetadata } from "../utils/uploadInitMetadata";
import { getUploadApiUrlFromEnv, getUploadAuthCredentialFromEnv } from "../config/uploadApiEnv";
import {
  getVideoUploadConfigAuthorization,
  getVideoUploadConfigBaseUrl,
} from "../config/videoUploadServiceConfig";

export interface CreateSessionParams {
  participantId?: string;
  /**
   * Upload API origin (no trailing slash); usually from VideoJournal `REACT_APP_UPLOAD_API_URL` via session params.
   * Optional host override may be passed through `CreateSessionParams`.
   */
  uploadApiBaseUrl?: string;
  /** Initiate body: `metadata` uses `contentType`, `size`, `duration`, and optional media fields. */
  metadata: UploadInitApiMetadata;
  /**
   * Full Authorization header (e.g. `Basic base64(user:pass)`).
   * Fallback: `globalThis.VIDEO_UPLOAD_SERVICE_CONFIG.authorization`, then `REACT_APP_UPLOAD_AUTH_HEADER` (raw base64 or full `Basic …`).
   */
  authorization?: string;
  /** Recording length in seconds (for offline queue metadata). */
  recordingDurationSeconds?: number;
}

/** Unix expiry: APIs may send seconds (< 1e12) or ms (>= 1e12). Client uses ms everywhere. */
function normalizeExpiryMs(raw: unknown): number | undefined {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return undefined;
  return raw < 1e12 ? raw * 1000 : raw;
}

function parseUploadPart(raw: unknown, context: string): UploadPartDescriptor {
  if (raw === null || typeof raw !== "object") {
    throw new Error(`Invalid upload session: ${context} part is not an object`);
  }
  const p = raw as Record<string, unknown>;
  const partNumber = p.partNumber;
  let range = p.range ?? p.byteRange;
  const presignedUrl = p.presignedUrl;
  const expiresAtRaw = p.expiresAt ?? p.presignedUrlExpiration;
  const expiresAt = normalizeExpiryMs(expiresAtRaw);

  const pn = typeof partNumber === "number" ? partNumber : typeof partNumber === "string" ? Number(partNumber) : NaN;
  if (!Number.isFinite(pn) || pn < 1) {
    throw new Error(`Invalid upload session: ${context} missing partNumber`);
  }
  if ((range === null || typeof range !== "object") && typeof p.startByte === "number" && typeof p.endByte === "number") {
    range = { start: p.startByte, end: p.endByte };
  }
  if (range === null || typeof range !== "object") {
    throw new Error(`Invalid upload session: ${context} missing range, byteRange, or legacy startByte/endByte`);
  }
  const rs = (range as Record<string, unknown>).start;
  const re = (range as Record<string, unknown>).end;
  if (typeof rs !== "number" || typeof re !== "number" || !Number.isFinite(rs) || !Number.isFinite(re)) {
    throw new Error(`Invalid upload session: ${context} invalid range.start / range.end`);
  }
  if (typeof presignedUrl !== "string" || !presignedUrl) {
    throw new Error(`Invalid upload session: ${context} missing presignedUrl`);
  }

  const out: UploadPartDescriptor = {
    partNumber: pn,
    range: { start: rs, end: re },
    presignedUrl,
  };
  if (typeof expiresAt === "number" && Number.isFinite(expiresAt)) {
    out.expiresAt = expiresAt;
  }
  return out;
}

function parseUploadParts(parts: unknown[], context: string): UploadPartDescriptor[] {
  return parts.map((raw, i) => parseUploadPart(raw, `${context}[${i}]`));
}

export interface InitiateUploadApiResponse {
  id: string;
  parts: unknown[];
}

function normalizeUploadBase(raw: string | undefined): string {
  const t = raw?.trim();
  if (!t) return "";
  return t.replace(/\/$/, "");
}

/** Global config → per-session override (dashboard message) → activity build-time env. */
export function resolveUploadApiBaseUrl(sessionOverride?: string): string {
  const fromGlobal = getVideoUploadConfigBaseUrl();
  if (fromGlobal) return fromGlobal;
  const fromMessage = normalizeUploadBase(sessionOverride);
  if (fromMessage) return fromMessage;
  const fromEnv = getUploadApiUrlFromEnv();
  if (fromEnv) return fromEnv;
  return "";
}

/** Headers for LAMP-server upload routes (Basic auth when configured). */
export function buildUploadAuthHeaders(authorization?: string): HeadersInit {
  const fromGlobal = getVideoUploadConfigAuthorization().trim();
  const fromEnv = getUploadAuthCredentialFromEnv();
  const fromParam = typeof authorization === "string" ? authorization.trim() : "";
  const raw = fromParam || fromGlobal || fromEnv;
  if (!raw) {
    return { "Content-Type": "application/json" };
  }
  const value = raw.toLowerCase().startsWith("basic ") ? raw : `Basic ${raw}`;
  const headers = new Headers();
  headers.set("Content-Type", "application/json");
  headers.set("Authorization", value);
  return headers;
}

/**
 * Create upload session via POST /participant/{id}/video/upload/initiate.
 */
export async function createUploadSession(
  params: CreateSessionParams,
): Promise<UploadSessionResponse> {
  if (!params.participantId) {
    throw new Error("participantId is required for upload initiation");
  }
  const base = resolveUploadApiBaseUrl(params.uploadApiBaseUrl);
  const path = `/participant/${encodeURIComponent(params.participantId)}/video/upload/initiate`;
  const url = base ? `${base}${path}` : path;

  const body: Record<string, unknown> = {
    metadata: params.metadata,
  };
  const response = await fetch(url, {
    method: "POST",
    headers: buildUploadAuthHeaders(params.authorization),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Upload session failed: ${response.status} ${text}`);
  }

  const data = (await response.json()) as InitiateUploadApiResponse;

  if (!data.id || !Array.isArray(data.parts) || data.parts.length === 0) {
    throw new Error("Invalid upload session: missing id or parts");
  }

  return {
    id: data.id,
    partDescriptors: parseUploadParts(data.parts, "initiate.parts"),
  };
}

export interface RefreshUrlResponse {
  parts: UploadPartDescriptor[];
}

export async function refreshUploadUrls(
  participantId: string,
  id: string,
  partNumbers: number[],
  authorization?: string,
  uploadApiBaseUrl?: string
): Promise<RefreshUrlResponse> {
  const base = resolveUploadApiBaseUrl(uploadApiBaseUrl);
  const path = `/participant/${encodeURIComponent(participantId)}/video/upload/refresh-urls`;
  const url = base ? `${base}${path}` : path;
  const response = await fetch(url, {
    method: "POST",
    headers: buildUploadAuthHeaders(authorization),
    body: JSON.stringify({ id, partNumbers }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Refresh upload URLs failed: ${response.status} ${text}`);
  }
  const data = (await response.json()) as { parts?: unknown[] };
  if (!Array.isArray(data.parts)) {
    throw new Error("Refresh upload URLs failed: missing parts");
  }
  return { parts: parseUploadParts(data.parts, "refresh.parts") };
}

export async function completeUpload(
  participantId: string,
  id: string,
  parts: { partNumber: number; etag: string }[],
  authorization?: string,
  uploadApiBaseUrl?: string
): Promise<{ status?: string; sha256?: string; fileId?: string; [key: string]: unknown }> {
  const base = resolveUploadApiBaseUrl(uploadApiBaseUrl);
  const path = `/participant/${encodeURIComponent(participantId)}/video/upload/complete`;
  const url = base ? `${base}${path}` : path;
  const response = await fetch(url, {
    method: "POST",
    headers: buildUploadAuthHeaders(authorization),
    body: JSON.stringify({ id, parts }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Complete upload failed: ${response.status} ${text}`);
  }
  return (await response.json()) as { status?: string; sha256?: string; fileId?: string; [key: string]: unknown };
}

export async function abortUpload(
  id: string,
  participantId: string,
  authorization?: string,
  uploadApiBaseUrl?: string
): Promise<void> {
  const base = resolveUploadApiBaseUrl(uploadApiBaseUrl);
  const path = `/participant/${encodeURIComponent(participantId)}/video/upload/abort`;
  const url = base ? `${base}${path}` : path;
  const response = await fetch(url, {
    method: "POST",
    headers: buildUploadAuthHeaders(authorization),
    body: JSON.stringify({ id }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Abort upload failed: ${response.status} ${text}`);
  }
}
