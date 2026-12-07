import { MutableRefObject, useCallback, useEffect, useRef, useState } from "react";

// Reusable phone-tilt input for activities. Uses deviceorientation, which
// reports the same angles on iOS and Android:
//   beta  = front/back tilt in degrees (top edge up is positive)
//   gamma = left/right tilt in degrees (right edge down is positive)
export interface TiltReading {
  beta: number;
  gamma: number;
  time: number;
}

export type TiltStatus =
  | "off" // not requested, e.g. on a computer
  | "needs-permission" // iOS: call requestPermission() from a tap
  | "waiting" // listening, no reading yet
  | "active"
  | "unavailable"; // denied, or no sensor readings arrived

const NO_READING_TIMEOUT_MS = 2000;

export function useTilt(enabled: boolean): {
  status: TiltStatus;
  reading: MutableRefObject<TiltReading | null>;
  requestPermission: () => Promise<void>;
} {
  const reading = useRef<TiltReading | null>(null);
  const Orientation: any = typeof window !== "undefined" ? (window as any).DeviceOrientationEvent : undefined;
  const needsPermission = !!Orientation && typeof Orientation.requestPermission === "function";
  const [status, setStatus] = useState<TiltStatus>(() =>
    !enabled ? "off" : !Orientation ? "unavailable" : needsPermission ? "needs-permission" : "waiting"
  );

  const listening = status === "waiting" || status === "active";

  useEffect(() => {
    if (!listening) return;
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      reading.current = { beta: e.beta, gamma: e.gamma, time: performance.now() };
      setStatus((s) => (s === "active" ? s : "active"));
    };
    window.addEventListener("deviceorientation", onOrientation);
    const timer = window.setTimeout(() => {
      if (!reading.current) setStatus("unavailable");
    }, NO_READING_TIMEOUT_MS);
    return () => {
      window.removeEventListener("deviceorientation", onOrientation);
      window.clearTimeout(timer);
    };
  }, [listening]);

  const requestPermission = useCallback(async () => {
    if (!needsPermission) return;
    try {
      const result = await Orientation.requestPermission();
      setStatus(result === "granted" ? "waiting" : "unavailable");
    } catch (e) {
      setStatus("unavailable");
    }
  }, [needsPermission, Orientation]);

  return { status, reading, requestPermission };
}
