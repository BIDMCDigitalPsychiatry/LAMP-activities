/**
 * Hook for video recording using browser Media APIs.
 * Handles camera permission, start/stop recording, and configurable limits.
 */

import { useState, useRef, useCallback, useEffect } from "react";
import type { ActivityConfig, ResolutionConstraints } from "../types/activityTypes";

const RESOLUTION_MAP: Record<string, ResolutionConstraints> = {
  "360p": { width: 640, height: 360 },
  "480p": { width: 854, height: 480 },
  "720p": { width: 1280, height: 720 },
  "1080p": { width: 1920, height: 1080 },
};

function parseBitrate(str: string): number | undefined {
  if (!str) return undefined;
  const m = str.match(/^(\d+(?:\.\d+)?)\s*Mbps$/i);
  if (m) return Math.floor(parseFloat(m[1]) * 1024 * 1024);
  const m2 = str.match(/^(\d+)\s*kbps$/i);
  if (m2) return parseInt(m2[1], 10) * 1024;
  return undefined;
}

export interface UseVideoRecorderState {
  stream: MediaStream | null;
  recording: boolean;
  recordedBlob: Blob | null;
  previewUrl: string | null;
  error: string | null;
  permissionDenied: boolean;
  durationSeconds: number;
  maxDurationReached: boolean;
}

export interface UseVideoRecorderReturn extends UseVideoRecorderState {
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  requestCamera: () => Promise<MediaStream | null>;
  clearRecording: () => void;
  clearError: () => void;
}

export function useVideoRecorder(config: ActivityConfig = {}): UseVideoRecorderReturn {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [maxDurationReached, setMaxDurationReached] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const maxDuration = Math.max(1, config.maxDuration ?? 60);
  const resolution = config.resolution ?? "720p";
  const constraints = RESOLUTION_MAP[resolution] ?? RESOLUTION_MAP["720p"];
  const frameRate = Math.min(30, Math.max(1, config.frameRate ?? 30));
  const bitrate = parseBitrate(config.maxBitrate ?? "2Mbps") ?? 2 * 1024 * 1024;

  useEffect(() => {
    const onOnline = (): void => {
      console.log(`[VideoJournal][recorder] window online — navigator.onLine=${navigator.onLine}`);
    };
    const onOffline = (): void => {
      console.log(`[VideoJournal][recorder] window offline — navigator.onLine=${navigator.onLine}`);
    };
    if (typeof window === "undefined") return undefined;
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    console.log(`[VideoJournal][recorder] hook mounted — navigator.onLine=${navigator.onLine}`);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const clearDurationTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setDurationSeconds(0);
    setMaxDurationReached(false);
  }, []);

  const requestCamera = useCallback(async (): Promise<MediaStream | null> => {
    setError(null);
    setPermissionDenied(false);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: constraints.width },
          height: { ideal: constraints.height },
          frameRate: { ideal: frameRate },
        },
        audio: true,
      });
      setStream(mediaStream);
      return mediaStream;
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setPermissionDenied(true);
        setError("Camera permission denied");
      } else {
        setError(err.message || "Failed to access camera");
      }
      return null;
    }
  }, [constraints.width, constraints.height, frameRate]);

  const stopRecording = useCallback(async (): Promise<void> => {
    clearDurationTimer();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
      mediaRecorderRef.current = null;
    }
    setRecording(false);
  }, [clearDurationTimer]);

  const startRecording = useCallback(async () => {
    setError(null);
    let currentStream = stream;
    if (!currentStream) {
      currentStream = await requestCamera();
      if (!currentStream) return;
    }
    try {
      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : MediaRecorder.isTypeSupported("video/webm")
          ? "video/webm"
          : "video/mp4";
      const options: MediaRecorderOptions = {
        mimeType,
        videoBitsPerSecond: bitrate,
        audioBitsPerSecond: 128000,
      };
      const recorder = new MediaRecorder(currentStream, options);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setRecordedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
      };
      recorder.onerror = () => setError("Recording error");
      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setRecording(true);
      setDurationSeconds(0);
      setMaxDurationReached(false);
      timerRef.current = setInterval(() => {
        setDurationSeconds((s) => {
          const next = s + 1;
          if (next >= maxDuration) {
            setMaxDurationReached(true);
            clearDurationTimer();
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start recording");
    }
  }, [stream, requestCamera, bitrate, maxDuration, clearDurationTimer, stopRecording]);

  const clearRecording = useCallback(() => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setRecordedBlob(null);
  }, [previewUrl]);

  const clearError = useCallback(() => setError(null), []);

  return {
    stream,
    recording,
    recordedBlob,
    previewUrl,
    error,
    permissionDenied,
    durationSeconds,
    maxDurationReached,
    startRecording,
    stopRecording,
    requestCamera,
    clearRecording,
    clearError,
  };
}
