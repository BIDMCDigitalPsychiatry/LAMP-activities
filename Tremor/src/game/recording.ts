import { MotionSample } from "../sensors/motionSource";
import { Series } from "./analysis";

// Converts motion readings to the units Apple's Core Motion and ResearchKit use,
// as in the mPower data: time in seconds from the start of the recording,
// acceleration without gravity in g, and rotation rate in radians per second
// around the device's x, y and z axes.

export const G = 9.80665;
const RAD = Math.PI / 180;
// Without a gravity-free reading from the browser, gravity is estimated by
// smoothing the acceleration with this time constant.
const GRAVITY_TAU_S = 0.5;
// Gaps longer than this, or fewer readings per second than this, mark a recording to check.
const MAX_GAP_MS = 250;
const MIN_RATE_HZ = 20;

export interface Recording {
  accel: Series;
  gyro: Series | null;
  // "device" when the browser removed gravity, "estimated" when the game did
  accel_source: "device" | "estimated";
  // Average gravity direction during the recording, in g, which shows how the phone was held
  gravity: [number, number, number];
  samples: number;
  median_interval_ms: number | null;
  // Longest stretch without a reading, including the start and end of the recording
  max_gap_ms: number;
  low_quality: boolean;
}

const round = (v: number, digits: number) => {
  const scale = 10 ** digits;
  return Math.round(v * scale) / scale;
};

export function toRecording(all: MotionSample[], start: number, end: number): Recording {
  const samples = all.filter((s) => s.t >= start && s.t < end).sort((a, b) => a.t - b.t);
  const fromDevice = samples.length > 0 && samples.every((s) => s.lx !== null);
  const hasGyro = samples.length > 0 && samples.every((s) => s.alpha !== null);

  const accel: Series = { t: [], x: [], y: [], z: [] };
  const gyro: Series = { t: [], x: [], y: [], z: [] };
  const gravitySum = [0, 0, 0];
  let gravity = samples.length ? [samples[0].ax, samples[0].ay, samples[0].az] : [0, 0, 0];
  let previous = start;
  for (const s of samples) {
    const t = round((s.t - start) / 1000, 3);
    let linear: number[];
    if (fromDevice) {
      linear = [s.lx as number, s.ly as number, s.lz as number];
      gravity = [s.ax - linear[0], s.ay - linear[1], s.az - linear[2]];
    } else {
      const k = 1 - Math.exp(-Math.max(0, s.t - previous) / 1000 / GRAVITY_TAU_S);
      gravity = gravity.map((g, i) => g + ([s.ax, s.ay, s.az][i] - g) * k);
      linear = [s.ax - gravity[0], s.ay - gravity[1], s.az - gravity[2]];
    }
    previous = s.t;
    gravity.forEach((g, i) => (gravitySum[i] += g));
    accel.t.push(t);
    accel.x.push(round(linear[0] / G, 4));
    accel.y.push(round(linear[1] / G, 4));
    accel.z.push(round(linear[2] / G, 4));
    if (hasGyro) {
      gyro.t.push(t);
      gyro.x.push(round((s.beta as number) * RAD, 4));
      gyro.y.push(round((s.gamma as number) * RAD, 4));
      gyro.z.push(round((s.alpha as number) * RAD, 4));
    }
  }

  const times = [start, ...samples.map((s) => s.t), end];
  const gaps = times.slice(1).map((v, i) => v - times[i]);
  const intervals = samples
    .slice(1)
    .map((s, i) => s.t - samples[i].t)
    .sort((a, b) => a - b);
  const median = intervals.length ? intervals[Math.floor(intervals.length / 2)] : null;
  const maxGap = Math.max(...gaps);
  const rate = (samples.length * 1000) / (end - start);
  return {
    accel,
    gyro: hasGyro ? gyro : null,
    accel_source: fromDevice ? "device" : "estimated",
    gravity: gravitySum.map((v) => round(samples.length ? v / samples.length / G : 0, 3)) as [number, number, number],
    samples: samples.length,
    median_interval_ms: median === null ? null : round(median, 1),
    max_gap_ms: round(maxGap, 1),
    low_quality: maxGap > MAX_GAP_MS || rate < MIN_RATE_HZ,
  };
}
