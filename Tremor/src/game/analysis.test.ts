import { describe, expect, test } from "@jest/globals";
import { Series, fft, resample, tremorMeasures, welch } from "./analysis";
import { seededNoise } from "../testUtils";

// A recording at an uneven ~60 Hz, like browser motion events.
function signal(seconds: number, f: (t: number) => [number, number, number], seed = 1): Series {
  const noise = seededNoise(seed);
  const s: Series = { t: [], x: [], y: [], z: [] };
  for (let t = 0; t < seconds; t += 1 / 60 + noise() * 0.004) {
    const [x, y, z] = f(t);
    s.t.push(t);
    s.x.push(x);
    s.y.push(y);
    s.z.push(z);
  }
  return s;
}

const sine = (hz: number, amplitude: number) => (t: number) => amplitude * Math.sin(2 * Math.PI * hz * t);

describe("tremorMeasures", () => {
  test("finds a 5 Hz tremor and its strength", () => {
    const wave = sine(5, 0.02);
    const m = tremorMeasures(signal(10, (t) => [wave(t), 0.5 * wave(t), 0.98]));
    expect(m.peak_hz).toBeCloseTo(5, 1);
    // RMS of the vector: amplitude x sqrt(1 + 0.25) / sqrt(2).
    expect(m.rms).toBeGreaterThan(0.02 * Math.sqrt(1.25 / 2) * 0.9);
    expect(m.rms).toBeLessThan(0.02 * Math.sqrt(1.25 / 2) * 1.1);
    expect(m.share_3_7).toBeGreaterThan(0.95);
    expect(m.peak_share).toBeGreaterThan(0.9);
  });

  test("a faster tremor falls outside the 3-7 Hz range", () => {
    const m = tremorMeasures(signal(10, (t) => [0, sine(9.5, 0.01)(t), 0]));
    expect(m.peak_hz).toBeCloseTo(9.5, 1);
    expect(m.share_3_7).toBeLessThan(0.05);
  });

  test("slow movement and gravity don't count as tremor", () => {
    const m = tremorMeasures(signal(10, (t) => [sine(0.5, 0.3)(t), 0.98 + sine(1, 0.1)(t), 0.1]));
    expect(m.rms).toBeLessThan(0.01);
  });

  test("noise has no strong peak", () => {
    const noise = seededNoise(7);
    const m = tremorMeasures(signal(10, () => [noise() * 0.01, noise() * 0.01, noise() * 0.01]));
    expect(m.peak_share).toBeLessThan(0.3);
  });

  test("works on a 5 second recording, but not on a very short one", () => {
    expect(tremorMeasures(signal(5, (t) => [sine(6, 0.01)(t), 0, 0])).peak_hz).toBeCloseTo(6, 0);
    expect(tremorMeasures(signal(0.5, (t) => [sine(6, 0.01)(t), 0, 0]))).toBeNull();
  });
});

test("welch's spectrum integrates to the variance", () => {
  const values = Array.from({ length: 1000 }, (_, i) => 3 * Math.sin((2 * Math.PI * 4 * i) / 50));
  const { freqs, psd } = welch(values, 50);
  const df = freqs[1] - freqs[0];
  expect(psd.reduce((a, b) => a + b, 0) * df).toBeCloseTo(4.5, 0);
});

test("fft matches a direct transform", () => {
  const re = [1, 2, 0, -1, 3, 0.5, -2, 1];
  const im = new Array(8).fill(0);
  const expected = re.map((_, k) =>
    re.reduce((sum, v, n) => [sum[0] + v * Math.cos((-2 * Math.PI * k * n) / 8), sum[1] + v * Math.sin((-2 * Math.PI * k * n) / 8)], [0, 0])
  );
  fft(re, im);
  expected.forEach(([r, i], k) => {
    expect(re[k]).toBeCloseTo(r, 9);
    expect(im[k]).toBeCloseTo(i, 9);
  });
});

test("resample interpolates onto a steady grid", () => {
  expect(resample([0, 0.1, 0.3], [0, 1, 3], 10)).toEqual([0, 1, 2, 3]);
});
