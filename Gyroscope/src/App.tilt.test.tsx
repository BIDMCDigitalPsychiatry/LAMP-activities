import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import App from "./App";

// Plays the activity in phone mode, driven by simulated orientation readings.
jest.mock("react-device-detect", () => ({ isMobile: true }));

const SIZE = 400; // canvas 400 x 400: start (200, 200), reach 128 px, 15 degrees of tilt to reach
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let container: HTMLDivElement;
let root: Root;
let posted: any[];
let beta = 30; // how the phone is held
let stream: ReturnType<typeof setInterval>;

function emitOrientation() {
  const e = new Event("deviceorientation");
  Object.defineProperty(e, "alpha", { value: 0 });
  Object.defineProperty(e, "beta", { value: beta });
  Object.defineProperty(e, "gamma", { value: 0 });
  Object.defineProperty(e, "timeStamp", { value: performance.now() });
  window.dispatchEvent(e);
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  // A phone held upright.
  Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: 844, configurable: true });
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  (window as any).DeviceOrientationEvent = function DeviceOrientationEvent() {};
  (window as any).ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  const noop = () => {};
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    new Proxy({}, { get: (_, key) => (key === "measureText" ? () => ({ width: 10 }) : noop) }) as any
  );
  jest.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0, top: 0, width: SIZE, height: SIZE, right: SIZE, bottom: SIZE, x: 0, y: 0, toJSON: noop,
  } as DOMRect);
  posted = [];
  jest.spyOn(window.parent, "postMessage").mockImplementation((message: any) => {
    posted.push(JSON.parse(message));
  });
  setVisibility("visible");
  beta = 30;
  stream = setInterval(emitOrientation, 16);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  clearInterval(stream);
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

const settings = { hold_time_ms: 0, blocks: [{ trials: 1, targets: 1, target_angle: 90 }] };
const mount = (element: React.ReactElement) => root.render(element);

function click(text: string) {
  const button = Array.from(container.querySelectorAll("button")).find((b) => b.textContent.trim() === text);
  expect(button).toBeTruthy();
  act(() => button.click());
}

async function wait(ms: number) {
  await act(async () => {
    await sleep(ms);
  });
}

async function start() {
  act(() => mount(<App data={{ configuration: { language: "en-US" }, activity: { settings } }} />));
  click("Next");
  await wait(50); // first readings arrive
  click("Start Game");
  click("Start");
  await wait(400); // calibration, then the dart sits in the start circle
}

test("plays a tilt throw and reports calibration and sensor rate", async () => {
  await start();
  // Tilt the top of the phone down 20 degrees, over about 200 ms.
  for (let i = 0; i < 10; i++) {
    beta -= 2;
    await wait(20);
  }
  await wait(1100);

  expect(posted).toHaveLength(1);
  const { static_data, temporal_slices } = posted[0];
  expect(static_data).toMatchObject({ input: "tilt", trials_completed: 1, hits: 1 });
  expect(static_data.sensor.calibrations).toEqual([expect.objectContaining({ reason: "block", x: 0, y: 30 })]);
  expect(static_data.sensor.samples).toBeGreaterThan(20);
  expect(static_data.sensor.median_interval_ms).toBeGreaterThan(0);
  expect(temporal_slices[0]).toMatchObject({ type: true, target_angle: 90 });
  expect(temporal_slices[0].movement_time).toBeGreaterThan(0);
});

test("hiding the page pauses the game and drops the current throw", async () => {
  await start();
  beta -= 4; // start moving
  await wait(40);
  act(() => setVisibility("hidden"));
  expect(container.textContent).toContain("Paused");
  expect(container.textContent).toContain("then tap Continue");
  act(() => setVisibility("visible"));
  await wait(50); // readings resume before the participant taps Continue
  click("Continue");
  await wait(400); // recalibrates where the phone is now
  for (let i = 0; i < 10; i++) {
    beta -= 2;
    await wait(20);
  }
  await wait(1100);
  const { static_data } = posted[0];
  expect(static_data.trials_completed).toBe(1);
  expect(static_data.sensor.calibrations.map((c: any) => c.reason)).toEqual(["block", "resume"]);
});
