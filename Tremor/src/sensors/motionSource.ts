// Phone motion sensors for activities, without React. One source can stream
// orientation (for tilt control) and/or raw motion (for recordings such as
// tremor). Samples carry the browser's event timestamps, on the same clock as
// performance.now().

export type SensorKind = "orientation" | "motion";

export type SensorStatus =
  | "idle" // not started
  | "needs-permission" // iOS: call requestPermission() from a tap
  | "starting" // listening, waiting for the first sample
  | "streaming"
  | "paused" // page hidden
  | "stalled" // samples stopped arriving while visible
  | "unavailable"; // see SensorError

export type SensorError = "unsupported" | "insecure" | "denied" | "no-data" | "error";

export interface OrientationSample {
  t: number;
  alpha: number | null;
  beta: number;
  gamma: number;
  // Tilt from the direction of gravity, in degrees. Unlike beta and gamma,
  // these respond equally to a tilt in any direction, whatever the hold angle.
  pitch: number;
  roll: number;
  screenAngle: number;
}

export interface MotionSample {
  t: number;
  // Acceleration including gravity, m/s^2, device axes.
  ax: number;
  ay: number;
  az: number;
  // Acceleration without gravity, m/s^2, when the browser provides it.
  lx: number | null;
  ly: number | null;
  lz: number | null;
  // Rotation rate in degrees per second, around z, x and y; null without a gyroscope.
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  interval: number;
  screenAngle: number;
}

export interface SampleStats {
  count: number;
  medianIntervalMs: number | null;
  maxGapMs: number | null;
}

export interface MotionSourceOptions {
  noDataMs?: number;
  stallMs?: number;
  bufferSize?: number;
}

const RAD = Math.PI / 180;

export function tiltFromOrientation(beta: number, gamma: number) {
  const b = beta * RAD;
  const g = gamma * RAD;
  return {
    pitch: Math.atan2(Math.sin(b), Math.cos(b) * Math.cos(g)) / RAD,
    roll: Math.asin(Math.max(-1, Math.min(1, Math.cos(b) * Math.sin(g)))) / RAD,
  };
}

export function screenAngle(): number {
  const angle = (window.screen as any)?.orientation?.angle ?? (window as any).orientation ?? 0;
  return ((Number(angle) % 360) + 360) % 360;
}

const EVENT_NAME: Record<SensorKind, string> = {
  orientation: "deviceorientation",
  motion: "devicemotion",
};

const eventClass = (kind: SensorKind): any =>
  (window as any)[kind === "orientation" ? "DeviceOrientationEvent" : "DeviceMotionEvent"];

export class MotionSource {
  status: SensorStatus = "idle";
  error: SensorError | null = null;
  private readonly kinds: SensorKind[];
  private readonly options: Required<MotionSourceOptions>;
  private latestSample: { orientation?: OrientationSample; motion?: MotionSample } = {};
  private buffers: { orientation: OrientationSample[]; motion: MotionSample[] } = { orientation: [], motion: [] };
  private times: { orientation: number[]; motion: number[] } = { orientation: [], motion: [] };
  private listeners = new Set<() => void>();
  private timers: number[] = [];
  private lastSampleTime = 0;
  private started = false;

  constructor(kinds: SensorKind[], options: MotionSourceOptions = {}) {
    this.kinds = kinds;
    this.options = { noDataMs: 2000, stallMs: 1000, bufferSize: 20000, ...options };
    if (typeof window === "undefined" || kinds.some((k) => !eventClass(k))) {
      this.setStatus("unavailable", "unsupported");
    } else if (window.isSecureContext === false) {
      this.setStatus("unavailable", "insecure");
    } else if (this.needsPermission()) {
      this.setStatus("needs-permission");
    }
  }

  needsPermission() {
    return this.kinds.some((k) => typeof eventClass(k)?.requestPermission === "function");
  }

  // Must be called synchronously from a tap or click on iOS.
  async requestPermission(): Promise<boolean> {
    if (this.status === "unavailable" && this.error !== "denied" && this.error !== "error") return false;
    try {
      for (const kind of this.kinds) {
        const request = eventClass(kind)?.requestPermission;
        if (typeof request === "function" && (await request.call(eventClass(kind))) !== "granted") {
          this.setStatus("unavailable", "denied");
          return false;
        }
      }
      this.setStatus("idle");
      return true;
    } catch (e) {
      this.setStatus("unavailable", "error");
      return false;
    }
  }

  start() {
    if (this.started || this.status === "unavailable" || this.status === "needs-permission") return;
    this.started = true;
    this.setStatus(document.visibilityState === "hidden" ? "paused" : "starting");
    for (const kind of this.kinds) window.addEventListener(EVENT_NAME[kind], this.onEvent);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.timers.push(window.setTimeout(() => this.checkNoData(), this.options.noDataMs));
    this.timers.push(window.setInterval(() => this.checkStall(), Math.max(100, this.options.stallMs / 4)) as unknown as number);
  }

  stop() {
    if (!this.started) return;
    this.started = false;
    for (const kind of this.kinds) window.removeEventListener(EVENT_NAME[kind], this.onEvent);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.timers.forEach((id) => {
      window.clearTimeout(id);
      window.clearInterval(id);
    });
    this.timers = [];
    if (this.status !== "unavailable") this.setStatus("idle");
  }

  latest(kind: "orientation"): OrientationSample | undefined;
  latest(kind: "motion"): MotionSample | undefined;
  latest(kind: SensorKind) {
    return this.latestSample[kind];
  }

  // Returns and clears the buffered samples, oldest first.
  drain(kind: "orientation"): OrientationSample[];
  drain(kind: "motion"): MotionSample[];
  drain(kind: SensorKind) {
    const samples = this.buffers[kind];
    this.buffers[kind] = [];
    return samples;
  }

  stats(kind: SensorKind): SampleStats {
    const t = this.times[kind];
    if (t.length < 2) return { count: t.length, medianIntervalMs: null, maxGapMs: null };
    const gaps = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b);
    const round = (v: number) => Math.round(v * 10) / 10;
    return { count: t.length, medianIntervalMs: round(gaps[Math.floor(gaps.length / 2)]), maxGapMs: round(gaps[gaps.length - 1]) };
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(status: SensorStatus, error: SensorError | null = null) {
    if (this.status === status && this.error === error) return;
    this.status = status;
    this.error = error;
    this.listeners.forEach((l) => l());
  }

  private push<K extends SensorKind>(kind: K, sample: K extends "orientation" ? OrientationSample : MotionSample) {
    (this.latestSample as any)[kind] = sample;
    const buffer = this.buffers[kind] as any[];
    buffer.push(sample);
    if (buffer.length > this.options.bufferSize) buffer.shift();
    const times = this.times[kind];
    times.push(sample.t);
    if (times.length > this.options.bufferSize) times.shift();
    this.lastSampleTime = sample.t;
    if (this.status !== "paused") this.setStatus("streaming");
  }

  private onEvent = (e: Event) => {
    const t = e.timeStamp;
    if (e.type === "deviceorientation") {
      const o = e as DeviceOrientationEvent;
      if (o.beta == null || o.gamma == null) return;
      this.push("orientation", {
        t,
        alpha: o.alpha,
        beta: o.beta,
        gamma: o.gamma,
        ...tiltFromOrientation(o.beta, o.gamma),
        screenAngle: screenAngle(),
      });
    } else {
      const m = e as DeviceMotionEvent;
      const a = m.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null || a.z == null) return;
      const r = m.rotationRate;
      const l = m.acceleration;
      const linear = l && l.x != null && l.y != null && l.z != null;
      const rotation = r && r.alpha != null && r.beta != null && r.gamma != null;
      this.push("motion", {
        t,
        ax: a.x,
        ay: a.y,
        az: a.z,
        lx: linear ? l.x : null,
        ly: linear ? l.y : null,
        lz: linear ? l.z : null,
        alpha: rotation ? r.alpha : null,
        beta: rotation ? r.beta : null,
        gamma: rotation ? r.gamma : null,
        interval: m.interval,
        screenAngle: screenAngle(),
      });
    }
  };

  private onVisibility = () => {
    if (document.visibilityState === "hidden") {
      this.setStatus("paused");
    } else if (this.status === "paused") {
      // Readings from before the page was hidden are stale.
      this.latestSample = {};
      this.setStatus("starting");
      this.timers.push(
        window.setTimeout(() => {
          if (this.status === "starting") this.setStatus("stalled");
        }, this.options.stallMs)
      );
    }
  };

  private checkNoData() {
    if (this.status === "starting" && this.lastSampleTime === 0 && document.visibilityState !== "hidden") {
      this.setStatus("unavailable", "no-data");
    }
  }

  private checkStall() {
    if (this.status === "streaming" && performance.now() - this.lastSampleTime > this.options.stallMs) {
      this.setStatus("stalled");
    }
  }
}
