import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import App from "./App";
import { cellCenter } from "./game/maze";
import { toScreen } from "./game/layout";
import { fakeCanvas, firstMaze } from "./testUtils";

// Renders the whole activity and plays it with the mouse and keyboard, as the
// dashboard would load it on a computer.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let container: HTMLDivElement;
let root: Root;
let posted: any[];
let canvas: ReturnType<typeof fakeCanvas>;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (window as any).ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  canvas = fakeCanvas();
  posted = [];
  jest.spyOn(window.parent, "postMessage").mockImplementation((message: any) => {
    posted.push(JSON.parse(message));
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

const settings = { mazes: 1, maze_set: "A" };
const { maze, L } = firstMaze(settings);
const mount = (element: React.ReactElement) => root.render(element);

function click(text: string) {
  const button = Array.from(container.querySelectorAll("button")).find((b) => b.textContent.trim() === text);
  expect(button).toBeTruthy();
  act(() => button.click());
}

function pointer(type: string, at: { x: number; y: number }) {
  const e = new MouseEvent(type, { clientX: at.x, clientY: at.y, bubbles: true });
  Object.defineProperty(e, "pointerType", { value: "mouse" });
  Object.defineProperty(e, "pointerId", { value: 1 });
  Object.defineProperty(e, "timeStamp", { value: performance.now() });
  act(() => {
    container.querySelector("canvas").dispatchEvent(e);
  });
}

function key(type: string, name: string) {
  const e = new KeyboardEvent(type, { key: name, bubbles: true });
  Object.defineProperty(e, "timeStamp", { value: performance.now() });
  act(() => {
    window.dispatchEvent(e);
  });
}

async function wait(ms: number) {
  await act(async () => {
    await sleep(ms);
  });
}

function start() {
  act(() => mount(<App data={{ configuration: { language: "en-US" }, activity: { settings } }} />));
  click("Next");
  click("Start Game");
  expect(container.textContent).toContain("Maze 1 of 1");
  click("Start");
}

test("drags the ball through a maze with the mouse and sends the results", async () => {
  start();
  const route = maze.solution.map(cellCenter);
  pointer("pointerdown", toScreen(L, route[0]));
  for (const p of route.slice(1)) {
    pointer("pointermove", toScreen(L, p));
    for (let i = 0; i < 40; i++) {
      await wait(25);
      const ball = canvas.ball(L);
      if (ball && Math.hypot(ball.x - p.x, ball.y - p.y) < 0.35) break;
    }
  }
  pointer("pointerup", toScreen(L, route[route.length - 1]));
  await wait(1100); // feedback

  expect(posted).toHaveLength(1);
  const result = posted[0];
  expect(result).toMatchObject({ done: true });
  expect(result.static_data).toMatchObject({
    task_version: 2,
    input: "mouse",
    seed: 1001,
    total_mazes: 1,
    mazes_completed: 1,
    timed_out: 0,
  });
  expect(result.temporal_slices).toHaveLength(1);
  expect(result.temporal_slices[0]).toMatchObject({ item: 0, level: 1, type: true, cols: 4, rows: 6, seed: maze.seed });
  expect(result.temporal_slices[0].value).toBeGreaterThan(0);
  expect(result.temporal_slices[0].cell_px).toBeCloseTo(L.cell, 1);
  expect(result.static_data.device).toMatchObject({ type: "computer" });
  expect(container.textContent).toContain("You reached the goal in 1 of 1 mazes.");
}, 20000);

test("a computer whose browser can ask for motion access still starts with the mouse", () => {
  const original = (window as any).DeviceOrientationEvent;
  (window as any).DeviceOrientationEvent = Object.assign(function DeviceOrientationEvent() {}, {
    requestPermission: () => Promise.resolve("granted"),
  });
  try {
    start();
    expect(container.textContent).not.toContain("Allow motion access");
  } finally {
    (window as any).DeviceOrientationEvent = original;
  }
});

test("the arrow keys move the ball, and the back arrow sends what was done so far, once", async () => {
  start();
  const before = (await wait(50), canvas.ball(L));
  key("keydown", "ArrowUp");
  await wait(300);
  key("keyup", "ArrowUp");
  await wait(50);
  const after = canvas.ball(L);
  expect(after.y).toBeLessThan(before.y - 0.1);
  expect(after.x).toBeCloseTo(before.x);

  const back = container.querySelector('button[aria-label="Back"]') as HTMLButtonElement;
  act(() => back.click());
  act(() => back.click());
  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({ clickBack: true });
  expect(posted[0].static_data).toMatchObject({ input: "keyboard", mazes_played: 0 });
  expect(posted[0].temporal_slices).toEqual([{ type: "manual_exit", value: true }]);
});
