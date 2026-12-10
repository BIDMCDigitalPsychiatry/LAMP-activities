import { expect, test } from "@jest/globals";
import { MotionSample } from "../sensors/motionSource";
import { G, toRecording } from "./recording";
import { tremorMeasures } from "./analysis";

// Readings every 16 ms from t = 1000 ms: a 5 Hz shake along x on top of
// gravity along z, and a 5 Hz rotation around x.
function readings(withLinear: boolean, withGyro = true): MotionSample[] {
  const out: MotionSample[] = [];
  for (let t = 1000; t < 12000; t += 16) {
    const shake = 0.2 * Math.sin((2 * Math.PI * 5 * (t - 1000)) / 1000);
    out.push({
      t,
      ax: shake,
      ay: 0,
      az: G,
      lx: withLinear ? shake : null,
      ly: withLinear ? 0 : null,
      lz: withLinear ? 0 : null,
      alpha: withGyro ? 0 : null,
      beta: withGyro ? 30 * Math.sin((2 * Math.PI * 5 * (t - 1000)) / 1000) : null,
      gamma: withGyro ? 0 : null,
      interval: 16,
      screenAngle: 0,
    });
  }
  return out;
}

test("keeps only the recording window, with time in seconds from its start", () => {
  const r = toRecording(readings(true), 2000, 7000);
  expect(r.accel.t[0]).toBeLessThan(0.016);
  expect(r.accel.t[r.accel.t.length - 1]).toBeLessThan(5);
  expect(r.samples).toBe(r.accel.t.length);
  expect(r.median_interval_ms).toBe(16);
  expect(r.low_quality).toBe(false);
});

test("uses Core Motion units: g and radians per second", () => {
  const r = toRecording(readings(true), 1000, 11000);
  expect(Math.max(...r.accel.x)).toBeCloseTo(0.2 / G, 3);
  expect(Math.max(...r.gyro.x)).toBeCloseTo((30 * Math.PI) / 180, 2);
  expect(r.accel_source).toBe("device");
  expect(r.gravity).toEqual([0, 0, 1]);
});

test("estimates gravity when the browser doesn't remove it", () => {
  const r = toRecording(readings(false), 1000, 11000);
  expect(r.accel_source).toBe("estimated");
  expect(r.gravity[2]).toBeCloseTo(1, 2);
  const m = tremorMeasures(r.accel);
  expect(m.peak_hz).toBeCloseTo(5, 1);
  // Smoothing leaves a little of the shake in the gravity estimate.
  expect(m.rms / (0.2 / G / Math.SQRT2)).toBeGreaterThan(0.9);
  expect(m.rms / (0.2 / G / Math.SQRT2)).toBeLessThan(1.1);
});

test("no gyroscope means no rotation data", () => {
  expect(toRecording(readings(true, false), 1000, 11000).gyro).toBeNull();
});

test("a gap in the readings marks the recording to check", () => {
  const gappy = readings(true).filter((s) => s.t < 4000 || s.t > 4500);
  const r = toRecording(gappy, 1000, 11000);
  expect(r.max_gap_ms).toBeGreaterThan(500);
  expect(r.low_quality).toBe(true);
});
