/**
 * Multipart upload hook with offline support: when the browser reports offline,
 * builds metadata + blob URL and posts to the parent frame for later upload.
 */

import { useState, useCallback, useEffect } from "react";
import { multipartUpload, type MultipartUploadOptions } from "../services/s3UploadService";
import type { CreateSessionParams } from "../services/uploadSessionService";

const LOG = "[VideoJournal][upload]";

export type UploadStatus = "idle" | "uploading" | "success" | "error" | "offline_queued";

/** Outbound message for LAMP parent iframe (JSON string). */
export interface VideoJournalOfflineQueueMessage {
  type: "VIDEO_JOURNAL_OFFLINE_QUEUE";
  payload: {
    id: string;
    /** Ephemeral blob: URL for the recorded file in this session. */
    fileUri: string;
    duration: number;
    createdAt: number;
    uploadStatus: "pending";
    participantId?: string;
    fileName: string;
    contentType: string;
    fileSize: number;
    mediaKind: string;
  };
}

export type UploadResult =
  | { ok: true; mode: "uploaded"; objectKey: string }
  | { ok: true; mode: "offline_queued"; queueId: string }
  | { ok: false; error: string };

export interface UseMultipartUploadState {
  status: UploadStatus;
  progress: number;
  totalParts: number;
  uploadedParts: number;
  error: string | null;
  objectKey: string | null;
  /** Set when last upload ended in offline queue mode. */
  offlineQueueId: string | null;
}

export interface UseMultipartUploadReturn extends UseMultipartUploadState {
  upload: (file: File, sessionParams: CreateSessionParams) => Promise<UploadResult>;
  reset: () => void;
}

function isBrowserOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `vj-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function broadcastOfflineQueue(message: VideoJournalOfflineQueueMessage): void {
  const json = JSON.stringify(message);
  console.log(`${LOG} offline queue message prepared`, message);

  try {
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      window.parent.postMessage(json, "*");
      console.log(`${LOG} postMessage → parent (VIDEO_JOURNAL_OFFLINE_QUEUE)`);
    } else {
      console.log(`${LOG} skip parent postMessage (no parent frame)`);
    }
  } catch (e) {
    console.warn(`${LOG} parent postMessage failed`, e);
  }
}

export function useMultipartUpload(): UseMultipartUploadReturn {
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [totalParts, setTotalParts] = useState(0);
  const [uploadedParts, setUploadedParts] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [objectKey, setObjectKey] = useState<string | null>(null);
  const [offlineQueueId, setOfflineQueueId] = useState<string | null>(null);

  useEffect(() => {
    const onOnline = (): void => {
      console.log(`${LOG} window "online" — navigator.onLine=${navigator.onLine}`);
    };
    const onOffline = (): void => {
      console.log(`${LOG} window "offline" — navigator.onLine=${navigator.onLine}`);
    };
    if (typeof window === "undefined") return undefined;
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    console.log(`${LOG} hook mounted — navigator.onLine=${navigator.onLine}`);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const upload = useCallback(
    async (
      file: File,
      sessionParams: CreateSessionParams
    ): Promise<UploadResult> => {
      setError(null);
      setOfflineQueueId(null);
      setObjectKey(null);
      setProgress(0);
      setUploadedParts(0);
      setTotalParts(0);

      const online = isBrowserOnline();

      console.log(`${LOG} upload() start — file=${file.name} size=${file.size} onLine=${online}`);

      if (!online) {
        console.log(`${LOG} offline — queue via postMessage (no multipart to API)`);
        setStatus("uploading");

        const id = randomId();
        const fileUri = URL.createObjectURL(file);
        const duration = Math.max(0, Math.round(sessionParams.recordingDurationSeconds ?? 0));
        const message: VideoJournalOfflineQueueMessage = {
          type: "VIDEO_JOURNAL_OFFLINE_QUEUE",
          payload: {
            id,
            fileUri,
            duration,
            createdAt: Date.now(),
            uploadStatus: "pending",
            participantId: sessionParams.participantId,
            fileName: file.name,
            contentType: file.type || sessionParams.metadata.contentType,
            fileSize: file.size,
            mediaKind: "video",
          },
        };

        broadcastOfflineQueue(message);

        setStatus("offline_queued");
        setProgress(100);
        setOfflineQueueId(id);
        console.log(`${LOG} offline queue complete — queueId=${id}`);

        return { ok: true, mode: "offline_queued", queueId: id };
      }

      setStatus("uploading");
      const options: MultipartUploadOptions = {
        sessionParams,
        onProgress: (uploaded, total) => {
          setUploadedParts(uploaded);
          setTotalParts(total);
          setProgress(total > 0 ? Math.round((uploaded / total) * 100) : 0);
        },
      };

      try {
        console.log(`${LOG} starting multipart pipeline`);
        const result = await multipartUpload(file, options);
        setObjectKey(result.objectKey);
        setStatus("success");
        setProgress(100);
        console.log(`${LOG} multipart finished — objectKey=${result.objectKey}`);
        return { ok: true, mode: "uploaded", objectKey: result.objectKey };
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        console.warn(`${LOG} multipart failed`, e);
        setError(message);
        setStatus("error");
        return { ok: false, error: message };
      }
    },
    []
  );

  const reset = useCallback(() => {
    setStatus("idle");
    setProgress(0);
    setTotalParts(0);
    setUploadedParts(0);
    setError(null);
    setObjectKey(null);
    setOfflineQueueId(null);
    console.log(`${LOG} reset()`);
  }, []);

  return {
    status,
    progress,
    totalParts,
    uploadedParts,
    error,
    objectKey,
    offlineQueueId,
    upload,
    reset,
  };
}
