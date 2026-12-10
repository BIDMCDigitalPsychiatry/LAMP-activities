import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import { MotionSource, tiltFromOrientation } from "./motionSource";

function orientation(beta: number | null, gamma: number | null, t: number) {
  const e = new Event("deviceorientation");
  Object.defineProperty(e, "alpha", { value: 0 });
  Object.defineProperty(e, "beta", { value: beta });
  Object.defineProperty(e, "gamma", { value: gamma });
  Object.defineProperty(e, "timeStamp", { value: t });
  window.dispatchEvent(e);
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

let source: MotionSource;

beforeEach(() => {
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  (window as any).DeviceOrientationEvent = function DeviceOrientationEvent() {};
  setVisibility("visible");
});

afterEach(() => {
  source?.stop();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test("streams samples with their event timestamps and tilt", () => {
  source = new MotionSource(["orientation"]);
  expect(source.status).toBe("idle");
  source.start();
  expect(source.status).toBe("starting");
  orientation(null, null, 5);
  expect(source.status).toBe("starting");
  orientation(30, 0, 10);
  expect(source.status).toBe("streaming");
  expect(source.latest("orientation")).toMatchObject({ t: 10, beta: 30, gamma: 0 });
  expect(source.latest("orientation").pitch).toBeCloseTo(30, 6);
  expect(source.drain("orientation")).toHaveLength(1);
  expect(source.drain("orientation")).toHaveLength(0);
});

test("reports sample intervals and gaps", () => {
  source = new MotionSource(["orientation"]);
  source.start();
  [0, 16, 32, 48, 100].forEach((t) => orientation(0, 0, t + 1));
  expect(source.stats("orientation")).toEqual({ count: 5, medianIntervalMs: 16, maxGapMs: 52 });
});

test("is unavailable without the sensor API or outside a secure context", () => {
  delete (window as any).DeviceOrientationEvent;
  expect(new MotionSource(["orientation"])).toMatchObject({ status: "unavailable", error: "unsupported" });
  (window as any).DeviceOrientationEvent = function DeviceOrientationEvent() {};
  Object.defineProperty(window, "isSecureContext", { value: false, configurable: true });
  expect(new MotionSource(["orientation"])).toMatchObject({ status: "unavailable", error: "insecure" });
});

test("asks for permission on iOS, and reports a denial or an error", async () => {
  const request = jest.fn<Promise<string>, []>().mockResolvedValue("granted");
  (window as any).DeviceOrientationEvent.requestPermission = request;
  source = new MotionSource(["orientation"]);
  expect(source.status).toBe("needs-permission");
  source.start();
  expect(source.status).toBe("needs-permission");
  expect(await source.requestPermission()).toBe(true);
  expect(source.status).toBe("idle");

  request.mockResolvedValue("denied");
  const denied = new MotionSource(["orientation"]);
  expect(await denied.requestPermission()).toBe(false);
  expect(denied).toMatchObject({ status: "unavailable", error: "denied" });

  request.mockRejectedValue(new Error("not from a tap"));
  const failed = new MotionSource(["orientation"]);
  expect(await failed.requestPermission()).toBe(false);
  expect(failed).toMatchObject({ status: "unavailable", error: "error" });
  // A failed request can be retried.
  request.mockResolvedValue("granted");
  expect(await failed.requestPermission()).toBe(true);
});

test("gives up when no readings arrive", () => {
  jest.useFakeTimers();
  source = new MotionSource(["orientation"]);
  source.start();
  jest.advanceTimersByTime(2000);
  expect(source).toMatchObject({ status: "unavailable", error: "no-data" });
});

test("pauses while hidden and drops stale readings", () => {
  source = new MotionSource(["orientation"]);
  source.start();
  orientation(10, 10, 1);
  setVisibility("hidden");
  expect(source.status).toBe("paused");
  setVisibility("visible");
  expect(source.status).toBe("starting");
  expect(source.latest("orientation")).toBeUndefined();
  orientation(10, 10, 2);
  expect(source.status).toBe("streaming");
});

test("reports a stall when readings don't resume after the page is shown again", () => {
  jest.useFakeTimers();
  source = new MotionSource(["orientation"], { stallMs: 1000 });
  source.start();
  orientation(0, 0, 1);
  setVisibility("hidden");
  setVisibility("visible");
  expect(source.status).toBe("starting");
  jest.advanceTimersByTime(1000);
  expect(source.status).toBe("stalled");
});

test("reports a stall when readings stop while visible", () => {
  jest.useFakeTimers();
  const now = jest.spyOn(performance, "now").mockReturnValue(1);
  source = new MotionSource(["orientation"], { stallMs: 1000 });
  source.start();
  orientation(0, 0, 1);
  now.mockReturnValue(5000);
  jest.advanceTimersByTime(500);
  expect(source.status).toBe("stalled");
  orientation(0, 0, 5001);
  expect(source.status).toBe("streaming");
});

test("raw gamma overstates a side tilt when the phone is held up; roll doesn't", () => {
  // The gamma that a 5 degree side tilt produces at a given hold angle.
  const gammaFor = (beta: number) => Math.asin(Math.sin((5 * Math.PI) / 180) / Math.cos((beta * Math.PI) / 180)) * (180 / Math.PI);
  for (const beta of [0, 45, 60, 75]) {
    expect(tiltFromOrientation(beta, gammaFor(beta)).roll).toBeCloseTo(5, 6);
  }
  expect(gammaFor(60)).toBeGreaterThan(9.9);
  expect(gammaFor(75)).toBeGreaterThan(19);
  expect(tiltFromOrientation(0, 0)).toEqual({ pitch: 0, roll: 0 });
});
