// Tremor measures from a recording. Each axis is resampled to a steady rate,
// its power spectrum is estimated with Welch's method, and the three axes'
// spectra are added together.

// Time in seconds; x, y, z in the sensor's units.
export interface Series {
  t: number[];
  x: number[];
  y: number[];
  z: number[];
}

export interface TremorMeasures {
  // Root mean square in the tremor band, in the sensor's units
  rms: number;
  // Frequency with the most power in the tremor band
  peak_hz: number;
  // Share of tremor-band power from 3 to 7 Hz, typical of Parkinsonian rest tremor
  share_3_7: number;
  // Share of tremor-band power within 0.5 Hz of the peak; higher is more rhythmic
  peak_share: number;
}

export const RATE_HZ = 50;
export const BAND_HZ: [number, number] = [3, 15];
export const LOW_BAND_HZ: [number, number] = [3, 7];
const PEAK_HALF_WIDTH_HZ = 0.5;
const MAX_SEGMENT = 256;
const MIN_SEGMENT = 64;

export function resample(t: number[], v: number[], rate: number): number[] {
  const out: number[] = [];
  if (t.length < 2) return out;
  let j = 0;
  for (let time = t[0]; time <= t[t.length - 1]; time = t[0] + out.length / rate) {
    while (j < t.length - 2 && t[j + 1] < time) j++;
    const span = t[j + 1] - t[j];
    const f = span > 0 ? (time - t[j]) / span : 0;
    out.push(v[j] + (v[j + 1] - v[j]) * Math.min(1, Math.max(0, f)));
  }
  return out;
}

// In-place radix-2 FFT; the length must be a power of 2.
export function fft(re: number[], im: number[]) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const wr = Math.cos(angle * k);
        const wi = Math.sin(angle * k);
        const a = start + k;
        const b = a + size / 2;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

// One-sided power spectral density, scaled so its integral is the variance.
export function welch(signal: number[], rate: number): { freqs: number[]; psd: number[] } | null {
  let segment = MAX_SEGMENT;
  while (segment > signal.length) segment >>= 1;
  if (segment < MIN_SEGMENT) return null;
  const window = Array.from({ length: segment }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / segment));
  const windowPower = window.reduce((sum, w) => sum + w * w, 0);
  const psd = new Array(segment / 2 + 1).fill(0);
  let count = 0;
  for (let start = 0; start + segment <= signal.length; start += segment / 2) {
    const slice = signal.slice(start, start + segment);
    const mean = slice.reduce((a, b) => a + b, 0) / segment;
    const re = slice.map((v, i) => (v - mean) * window[i]);
    const im = new Array(segment).fill(0);
    fft(re, im);
    for (let k = 0; k <= segment / 2; k++) {
      const power = (re[k] * re[k] + im[k] * im[k]) / (rate * windowPower);
      psd[k] += k === 0 || k === segment / 2 ? power : 2 * power;
    }
    count++;
  }
  return { freqs: psd.map((_, k) => (k * rate) / segment), psd: psd.map((p) => p / count) };
}

export function tremorMeasures(series: Series): TremorMeasures | null {
  const spectra = [series.x, series.y, series.z].map((v) => welch(resample(series.t, v, RATE_HZ), RATE_HZ));
  if (spectra.some((s) => !s)) return null;
  const { freqs } = spectra[0]!;
  const psd = freqs.map((_, k) => spectra.reduce((sum, s) => sum + s!.psd[k], 0));
  const df = freqs[1] - freqs[0];
  const inRange = (f: number, [lo, hi]: [number, number]) => f >= lo && f <= hi;
  const power = (range: [number, number]) => freqs.reduce((sum, f, k) => sum + (inRange(f, range) ? psd[k] * df : 0), 0);

  const total = power(BAND_HZ);
  let peak = -1;
  freqs.forEach((f, k) => {
    if (inRange(f, BAND_HZ) && (peak < 0 || psd[k] > psd[peak])) peak = k;
  });
  // Parabolic interpolation between bins for a finer peak frequency.
  let peakHz = freqs[peak];
  if (peak > 0 && peak < psd.length - 1) {
    const [a, b, c] = [psd[peak - 1], psd[peak], psd[peak + 1]];
    const denominator = a - 2 * b + c;
    if (denominator !== 0) peakHz += (0.5 * (a - c) * df) / denominator;
  }
  return {
    rms: Math.sqrt(total),
    peak_hz: peakHz,
    share_3_7: total > 0 ? power(LOW_BAND_HZ) / total : 0,
    peak_share: total > 0 ? power([peakHz - PEAK_HALF_WIDTH_HZ, peakHz + PEAK_HALF_WIDTH_HZ]) / total : 0,
  };
}
