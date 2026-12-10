import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import App from "./App";
import { cellCenter } from "./game/maze";
import { toScreen } from "./game/layout";
import { fakeCanvas, firstMaze } from "./testUtils";

// Plays the activity in phone mode, steering with simulated orientation
// readings the way a participant watching the ball would.
jest.mock("react-device-detect", () => ({ isMobile: true }));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let container: HTMLDivElement;
let root: Root;
let posted: any[];
let canvas: ReturnType<typeof fakeCanvas>;
let beta = 30; // how the phone is held
let gamma = 0;
let stream: ReturnType<typeof setInterval>;

function emitOrientation() {
  const e = new Event("deviceorientation");
  Object.defineProperty(e, "alpha", { value: 0 });
  Object.defineProperty(e, "beta", { value: beta });
  Object.defineProperty(e, "gamma", { value: gamma });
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
  canvas = fakeCanvas();
  posted = [];
  jest.spyOn(window.parent, "postMessage").mockImplementation((message: any) => {
    posted.push(JSON.parse(message));
  });
  setVisibility("visible");
  beta = 30;
  gamma = 0;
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

const settings = { mazes: 1, maze_set: "A" };
const { maze, L } = firstMaze(settings);
const route = maze.solution.map(cellCenter);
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

async function start(extra: object = {}) {
  act(() => mount(<App data={{ configuration: { language: "en-US" }, activity: { settings: { ...settings, ...extra } } }} />));
  click("Next");
  await wait(50); // first readings arrive
  click("Start Game");
  click("Start");
  await wait(400); // calibration
}

function finger(type: string, at: { x: number; y: number }) {
  const e = new MouseEvent(type, { clientX: at.x, clientY: at.y, bubbles: true });
  Object.defineProperty(e, "pointerType", { value: "touch" });
  Object.defineProperty(e, "pointerId", { value: 7 });
  Object.defineProperty(e, "timeStamp", { value: performance.now() });
  act(() => {
    container.querySelector("canvas").dispatchEvent(e);
  });
}

// Drags the ball along the route with a finger.
async function dragAlong(cells: { x: number; y: number }[]) {
  finger("pointerdown", toScreen(L, cells[0]));
  for (const p of cells.slice(1)) {
    finger("pointermove", toScreen(L, p));
    for (let i = 0; i < 40; i++) {
      await wait(25);
      const ball = canvas.ball(L);
      if (ball && Math.hypot(ball.x - p.x, ball.y - p.y) < 0.35) break;
    }
  }
  finger("pointerup", toScreen(L, cells[cells.length - 1]));
}

// Tilts toward each cell on the route in turn, from where the phone was held.
async function tiltAlong(cells: { x: number; y: number }[]) {
  for (const p of cells) {
    for (let i = 0; i < 100; i++) {
      await wait(20);
      const ball = canvas.ball(L);
      if (!ball) continue;
      const dx = p.x - ball.x;
      const dy = p.y - ball.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.35) break;
      const tilt = Math.min(20, 4 + d * 25);
      gamma = (dx / d) * tilt;
      beta = 30 + (dy / d) * tilt;
    }
  }
  gamma = 0;
  beta = 30;
}

test("tilting the phone rolls the ball through the maze", async () => {
  await start();
  await tiltAlong(route.slice(1));
  await wait(1100);

  expect(posted).toHaveLength(1);
  const { static_data, temporal_slices } = posted[0];
  expect(static_data).toMatchObject({ input: "tilt", mazes_completed: 1, pauses: {}, device: { type: "phone" } });
  expect(static_data.input_distance).toBeUndefined();
  expect(static_data.sensor.calibrations).toEqual([expect.objectContaining({ reason: "maze", x: 0, y: 30 })]);
  expect(static_data.sensor.samples).toBeGreaterThan(50);
  expect(static_data.sensor.median_interval_ms).toBeGreaterThan(0);
  expect(temporal_slices[0]).toMatchObject({ type: true, pauses: 0 });
  expect(temporal_slices[0].reaction_time).toBeGreaterThan(0);
}, 30000);

test("hiding the page pauses the maze and its clock; Continue recalibrates", async () => {
  await start();
  await tiltAlong(route.slice(1, 3));
  act(() => setVisibility("hidden"));
  expect(container.textContent).toContain("Paused");
  await wait(1500); // not counted
  act(() => setVisibility("visible"));
  await wait(50); // readings resume before the participant taps Continue
  click("Continue");
  await wait(400);
  await tiltAlong(route.slice(3));
  const end = performance.now();
  await wait(1100);

  const { static_data, temporal_slices } = posted[0];
  expect(static_data.mazes_completed).toBe(1);
  expect(static_data.pauses).toEqual({ hidden: 1 });
  expect(static_data.sensor.calibrations.map((c: any) => c.reason)).toEqual(["maze", "resume"]);
  expect(temporal_slices[0].pauses).toBe(1);
  expect(temporal_slices[0].value).toBeLessThan(end - static_data.sensor.calibrations[0].t - 1500);
}, 30000);

test("tapping the maze recenters", async () => {
  await start();
  act(() => {
    (container.querySelector("canvas") as HTMLCanvasElement).click();
  });
  await wait(400);
  act(() => {
    (container.querySelector('button[aria-label="Back"]') as HTMLButtonElement).click();
  });
  expect(posted[0].static_data.sensor.calibrations.map((c: any) => c.reason)).toEqual(["maze", "recenter"]);
});

test("with both inputs, a finger drag takes over from tilt, and each input's distance is recorded", async () => {
  await start({ input: "both" });
  await tiltAlong(route.slice(1, 3));
  await dragAlong(route.slice(2));
  await wait(1100);

  const { static_data, temporal_slices } = posted[0];
  expect(static_data).toMatchObject({ input: "both", mazes_completed: 1 });
  expect(static_data.sensor.samples).toBeGreaterThan(0);
  expect(temporal_slices[0].input_distance.tilt).toBeGreaterThan(0.5);
  expect(temporal_slices[0].input_distance.touch).toBeGreaterThan(0.5);
  expect(static_data.input_distance).toEqual(temporal_slices[0].input_distance);
}, 30000);

test("with the drag setting, a phone with a motion sensor drags instead of tilting", async () => {
  act(() => mount(<App data={{ configuration: { language: "en-US" }, activity: { settings: { ...settings, input: "drag" } } }} />));
  click("Next");
  expect(container.textContent).toContain("Drag the blue ball with your finger");
  click("Start Game");
  click("Start");
  await dragAlong(route);
  await wait(1100);
  const { static_data } = posted[0];
  expect(static_data).toMatchObject({ input: "touch", mazes_completed: 1 });
  expect(static_data.sensor).toBeUndefined();
}, 30000);
