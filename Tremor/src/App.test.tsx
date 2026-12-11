import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import App from "./App";

// Plays the activity on a simulated phone that shakes at 5 Hz.
let mockMobile = true;
jest.mock("react-device-detect", () => ({
  get isMobile() {
    return mockMobile;
  },
  isTablet: false,
  osName: "Android",
  osVersion: "14",
}));
jest.mock("./game/timing", () => ({ COUNTDOWN_MS: 300, MIN_DURATION_S: 1, SETTLE_MS: 50 }));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let container: HTMLDivElement;
let root: Root;
let posted: any[];
let stream: ReturnType<typeof setInterval>;
const G = 9.80665;

function emitMotion() {
  const now = performance.now();
  const shake = 0.3 * Math.sin((2 * Math.PI * 5 * now) / 1000);
  const e = new Event("devicemotion");
  Object.defineProperty(e, "accelerationIncludingGravity", { value: { x: shake, y: 0, z: G } });
  Object.defineProperty(e, "acceleration", { value: { x: shake, y: 0, z: 0 } });
  Object.defineProperty(e, "rotationRate", { value: { alpha: 0, beta: 40 * Math.sin((2 * Math.PI * 5 * now) / 1000), gamma: 0 } });
  Object.defineProperty(e, "interval", { value: 16 });
  Object.defineProperty(e, "timeStamp", { value: now });
  window.dispatchEvent(e);
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mockMobile = true;
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  (window as any).DeviceMotionEvent = function DeviceMotionEvent() {};
  posted = [];
  jest.spyOn(window.parent, "postMessage").mockImplementation((message: any) => {
    posted.push(JSON.parse(message));
  });
  setVisibility("visible");
  stream = setInterval(emitMotion, 16);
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

function click(text: string) {
  const button = Array.from(container.querySelectorAll("button")).find((b) => b.textContent.trim() === text);
  expect(button).toBeTruthy();
  act(() => button.click());
}

const mount = (element: React.ReactElement) => root.render(element);

async function wait(ms: number) {
  await act(async () => {
    await sleep(ms);
  });
}

async function start(settings: object) {
  act(() => mount(<App data={{ configuration: { language: "en-US" }, activity: { settings } }} />));
  click("Next");
  await wait(100); // first readings arrive
  click("Begin");
}

// Countdown, recording and the settling time.
const RECORDING_MS = 300 + 2000 + 300;

test("records each position and measures the tremor", async () => {
  await start({ positions: ["in_lap", "touch_nose"], hands: "left", duration_s: 2 });
  expect(container.textContent).toContain("Left hand");
  click("Next");
  expect(container.textContent).toContain("Hand in your lap");
  expect(container.querySelector('svg[data-position="in_lap"]')).toBeTruthy();
  click("Start");
  await wait(RECORDING_MS);
  expect(container.textContent).toContain("Touch your nose");
  click("Start");
  await wait(RECORDING_MS);

  expect(posted).toHaveLength(1);
  const { static_data, temporal_slices } = posted[0];
  expect(posted[0]).toMatchObject({ done: true });
  expect(static_data).toMatchObject({
    task_version: 1,
    input: "motion",
    hands: ["left"],
    recordings_planned: 2,
    recordings_completed: 2,
    recordings_skipped: 0,
    retries: 0,
    device: { type: "phone", os: "Android", os_version: "14" },
  });
  expect(temporal_slices).toHaveLength(2);
  const [lap, nose] = temporal_slices;
  expect(lap).toMatchObject({ item: 0, type: true, hand: "left", position: "in_lap", accel_source: "device", duration: 2000 });
  expect(nose).toMatchObject({ item: 1, position: "touch_nose" });
  expect(lap.accel_peak_hz).toBeGreaterThan(4.5);
  expect(lap.accel_peak_hz).toBeLessThan(5.5);
  expect(lap.gyro_peak_hz).toBeGreaterThan(4.5);
  expect(lap.gyro_peak_hz).toBeLessThan(5.5);
  expect(lap.value).toBe(lap.accel_rms);
  expect(lap.accel_rms).toBeGreaterThan((0.3 / G / Math.SQRT2) * 0.8);
  expect(lap.accel_rms).toBeLessThan((0.3 / G / Math.SQRT2) * 1.2);
  // Raw readings in mhealthtools' t, x, y, z layout.
  expect(Object.keys(lap.accel)).toEqual(["t", "x", "y", "z"]);
  expect(lap.accel.t.length).toBeGreaterThan(80);
  expect(lap.accel.t[lap.accel.t.length - 1]).toBeLessThanOrEqual(2);
  expect(lap.gyro.x.length).toBe(lap.accel.t.length);
  expect(container.textContent).toContain("You completed 2 of 2 recordings.");
}, 20000);

test("a participant can skip a hand they can't use", async () => {
  await start({ positions: ["in_lap"], hand_order: "left_first", duration_s: 2, record_raw: false });
  click("I can't use this hand");
  expect(container.textContent).toContain("Right hand");
  click("Next");
  click("Start");
  await wait(RECORDING_MS);

  const { static_data, temporal_slices } = posted[0];
  expect(static_data).toMatchObject({ hands: ["left", "right"], recordings_completed: 1, recordings_skipped: 1, score: 50 });
  expect(temporal_slices[0]).toMatchObject({ hand: "left", type: false, skipped: "hand", value: null });
  expect(temporal_slices[1]).toMatchObject({ hand: "right", type: true });
  expect(temporal_slices[1].accel).toBeUndefined();
}, 20000);

test("hiding the page stops the recording, which is done again", async () => {
  await start({ positions: ["at_shoulder"], hands: "right", duration_s: 2 });
  click("Next");
  click("Start");
  await wait(800);
  act(() => setVisibility("hidden"));
  expect(container.textContent).toContain("Recording stopped");
  await wait(300);
  act(() => setVisibility("visible"));
  await wait(200); // readings resume
  click("Try again");
  click("Start");
  await wait(RECORDING_MS);

  const { static_data, temporal_slices } = posted[0];
  expect(static_data).toMatchObject({ recordings_completed: 1, retries: 1, interruptions: { hidden: 1 } });
  expect(temporal_slices[0]).toMatchObject({ type: true, retries: 1 });
  expect(temporal_slices[0].max_gap_ms).toBeLessThan(100);
}, 20000);

test("the back arrow sends what was done so far", async () => {
  await start({ positions: ["in_lap", "at_shoulder"], hands: "left", duration_s: 2 });
  click("Next");
  click("Start");
  await wait(RECORDING_MS);
  act(() => {
    (container.querySelector('button[aria-label="Back"]') as HTMLButtonElement).click();
  });
  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({ clickBack: true });
  expect(posted[0].temporal_slices).toEqual([expect.objectContaining({ item: 0, type: true }), { type: "manual_exit", value: true }]);
}, 20000);

test("a computer is asked to use a phone instead", () => {
  mockMobile = false;
  act(() => mount(<App data={{ configuration: { language: "en-US" }, activity: { settings: {} } }} />));
  click("Next");
  expect(container.textContent).toContain("This activity needs a phone");
  expect(Array.from(container.querySelectorAll("button")).some((b) => b.textContent === "Begin")).toBe(false);
});
