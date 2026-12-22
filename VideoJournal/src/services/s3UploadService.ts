/**
 * Multipart upload via backend-driven part descriptors.
 * 1. Initiate upload with file metadata (API returns byte-ranged parts + presigned URLs + per-part `expiresAt` ms)
 * 2. Before each PUT, refresh the URL if `expiresAt` is within the safety window (clock skew / slow queues)
 * 3. On 401/403 (expired or bad signature), refresh that part immediately — no wasted backoff on a dead URL
 * 4. Transient 5xx / network errors use limited backoff retries on the same URL
 * 5. Complete upload with uploaded part ETags; abort on unrecoverable failures
 */

import {
  createUploadSession,
  abortUpload,
  completeUpload,
  refreshUploadUrls,
  type CreateSessionParams,
} from "./uploadSessionService";
import type { UploadPartDescriptor, UploadSessionResponse } from "../types/activityTypes";

const MAX_CONCURRENT_UPLOADS = 4;
/** Refresh presigned URLs this many ms before `expiresAt` (per part). */
const PRESIGN_EXPIRY_SAFETY_MS = 60_000;
const MAX_TRANSIENT_RETRIES = 3;
/** Upper bound on PUT / refresh cycles per part (covers many expiry refreshes + transient retries). */
const MAX_PART_PUT_ITERATIONS = 32;

interface PartUploadAuthContext {
  participantId: string;
  id: string;
  authorization?: string;
  uploadApiBaseUrl?: string;
}

function partUrlExpiringSoon(part: UploadPartDescriptor, nowMs: number): boolean {
  if (part.expiresAt == null || !Number.isFinite(part.expiresAt)) {
    return false;
  }
  return nowMs >= part.expiresAt - PRESIGN_EXPIRY_SAFETY_MS;
}

async function refreshPartDescriptor(
  partNumber: number,
  ctx: PartUploadAuthContext
): Promise<UploadPartDescriptor> {
  const refreshed = await refreshUploadUrls(
    ctx.participantId,
    ctx.id,
    [partNumber],
    ctx.authorization,
    ctx.uploadApiBaseUrl
  );
  const next = refreshed.parts.find((p) => p.partNumber === partNumber);
  if (!next) {
    throw new Error(`No refreshed URL returned for part ${partNumber}`);
  }
  return next;
}

async function ensureFreshPresignedUrl(
  part: UploadPartDescriptor,
  ctx: PartUploadAuthContext
): Promise<UploadPartDescriptor> {
  if (!partUrlExpiringSoon(part, Date.now())) {
    return part;
  }
  return refreshPartDescriptor(part.partNumber, ctx);
}

function delayTransientMs(attempt: number): Promise<void> {
  const initialDelayMs = 1000;
  const maxDelayMs = 10000;
  const backoffMultiplier = 2;
  const exponential = Math.min(initialDelayMs * Math.pow(backoffMultiplier, attempt), maxDelayMs);
  const jitter = exponential * 0.1 * (Math.random() * 2 - 1);
  const delayMs = Math.round(exponential + jitter);
  return new Promise((r) => setTimeout(r, delayMs));
}

function readErrorStatus(e: unknown): number | undefined {
  if (typeof e === "object" && e !== null && "status" in e) {
    const s = (e as { status: unknown }).status;
    return typeof s === "number" ? s : undefined;
  }
  return undefined;
}

function isLikelyAuthOrSignatureFailure(status: number): boolean {
  return status === 403 || status === 401;
}

function isTransientHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status < 600);
}

async function putPartToPresignedUrl(
  part: UploadPartDescriptor,
  file: File
): Promise<{ partNumber: number; etag: string }> {
  const { start, end } = part.range;
  const chunkBlob = file.slice(start, end + 1);
  const response = await fetch(part.presignedUrl, {
    method: "PUT",
    body: chunkBlob,
  });
  if (!response.ok) {
    const err = new Error(`Part ${part.partNumber} upload failed: ${response.status}`) as Error & { status: number };
    err.status = response.status;
    throw err;
  }
  const etag = response.headers.get("ETag");
  if (!etag) {
    throw new Error(`Part ${part.partNumber}: missing ETag`);
  }
  return { partNumber: part.partNumber, etag };
}

async function uploadSinglePart(
  initialPart: UploadPartDescriptor,
  file: File,
  ctx: PartUploadAuthContext
): Promise<{ partNumber: number; etag: string }> {
  let part = initialPart;
  let transientRetries = 0;

  for (let i = 0; i < MAX_PART_PUT_ITERATIONS; i++) {
    part = await ensureFreshPresignedUrl(part, ctx);

    try {
      return await putPartToPresignedUrl(part, file);
    } catch (e) {
      const status = readErrorStatus(e);

      if (status !== undefined && isLikelyAuthOrSignatureFailure(status)) {
        part = await refreshPartDescriptor(part.partNumber, ctx);
        transientRetries = 0;
        continue;
      }

      if (status !== undefined && isTransientHttpStatus(status)) {
        if (transientRetries >= MAX_TRANSIENT_RETRIES) {
          throw e instanceof Error ? e : new Error(String(e));
        }
        await delayTransientMs(transientRetries);
        transientRetries += 1;
        continue;
      }

      if (status === undefined) {
        if (transientRetries >= MAX_TRANSIENT_RETRIES) {
          throw e instanceof Error ? e : new Error(String(e));
        }
        await delayTransientMs(transientRetries);
        transientRetries += 1;
        continue;
      }

      throw e instanceof Error ? e : new Error(String(e));
    }
  }

  throw new Error(`Part ${initialPart.partNumber}: exceeded upload retry budget`);
}

/**
 * Run tasks with a concurrency limit; optional onComplete called after each task.
 */
async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
  onComplete?: () => void
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;

  async function worker(): Promise<void> {
    while (index < items.length) {
      const i = index++;
      const item = items[i];
      if (item === undefined) break;
      results[i] = await fn(item);
      onComplete?.();
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export interface MultipartUploadOptions {
  sessionParams: CreateSessionParams;
  onProgress?: (uploadedParts: number, totalParts: number) => void;
  /** Max concurrent part uploads (default 4) */
  concurrency?: number;
}

export interface MultipartUploadResult {
  objectKey: string;
  id: string;
}

async function multipartUploadViaApi(
  file: File,
  sessionParams: CreateSessionParams,
  onProgress: MultipartUploadOptions["onProgress"],
  concurrency: number
): Promise<MultipartUploadResult> {
  if (!sessionParams.participantId) {
    throw new Error("participantId is required for multipart upload");
  }

  const session: UploadSessionResponse = await createUploadSession({
    ...sessionParams,
    metadata: {
      ...sessionParams.metadata,
      contentType: file.type || sessionParams.metadata.contentType,
      size: file.size,
    },
  });
  const totalParts = session.partDescriptors.length;
  console.log(`[VideoJournal][upload][s3] initiate OK — id=${session.id} parts=${totalParts}`);

  const ctx: PartUploadAuthContext = {
    participantId: sessionParams.participantId,
    id: session.id,
    authorization: sessionParams.authorization,
    uploadApiBaseUrl: sessionParams.uploadApiBaseUrl,
  };

  let failed = false;
  let uploadError: Error | null = null;
  let completedCount = 0;

  const partResults = await runWithConcurrency(
    session.partDescriptors,
    Math.min(concurrency, MAX_CONCURRENT_UPLOADS),
    async (part) => {
      if (failed) throw new Error("Upload aborted");
      return uploadSinglePart(part, file, ctx);
    },
    () => {
      completedCount += 1;
      onProgress?.(completedCount, totalParts);
    }
  ).catch((e) => {
    failed = true;
    uploadError = e instanceof Error ? e : new Error(String(e));
    return [];
  });

  const completedParts = partResults.slice().sort((a, b) => a.partNumber - b.partNumber);
  if (failed && uploadError) {
    try {
      await abortUpload(
        session.id,
        sessionParams.participantId,
        sessionParams.authorization,
        sessionParams.uploadApiBaseUrl
      );
    } catch (_) {
      // Best-effort abort; still throw original error
    }
    throw uploadError;
  }

  const completeResult = await completeUpload(
    sessionParams.participantId,
    session.id,
    completedParts,
    sessionParams.authorization,
    sessionParams.uploadApiBaseUrl
  );
  const objectKey =
    typeof completeResult.fileId === "string" && completeResult.fileId
      ? completeResult.fileId
      : typeof completeResult.sha256 === "string" && completeResult.sha256
        ? completeResult.sha256
        : session.id;
  console.log("[VideoJournal][upload][s3] complete multipart OK —", objectKey);

  return { objectKey, id: session.id };
}

/** Multipart upload via `REACT_APP_UPLOAD_API_URL` (or host `VIDEO_UPLOAD_SERVICE_CONFIG`) only. */
export async function multipartUpload(
  file: File,
  options: MultipartUploadOptions
): Promise<MultipartUploadResult> {
  const { sessionParams, onProgress, concurrency = MAX_CONCURRENT_UPLOADS } = options;
  return multipartUploadViaApi(file, sessionParams, onProgress, concurrency);
}
