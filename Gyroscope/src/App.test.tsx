import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import App from "./App";

// Renders the whole activity and plays it with pointer events, as the
// dashboard would load it on a computer.

const SIZE = 800; // canvas is 800 x 800: start (400, 400), reach 256 px
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let container: HTMLDivElement;
let root: Root;
let posted: any[];

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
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
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

const settings = { hold_time_ms: 0, blocks: [{ trials: 2, targets: 1, target_angle: 90 }] };
const mount = (element: React.ReactElement) => root.render(element);

function click(text: string) {
  const button = Array.from(container.querySelectorAll("button")).find((b) => b.textContent.trim() === text);
  expect(button).toBeTruthy();
  act(() => button.click());
}

function pointer(type: string, x: number, y: number) {
  const canvas = container.querySelector("canvas");
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true });
  Object.defineProperty(e, "pointerType", { value: "mouse" });
  Object.defineProperty(e, "timeStamp", { value: performance.now() });
  act(() => {
    canvas.dispatchEvent(e);
  });
}

async function frames(ms: number) {
  await act(async () => {
    await sleep(ms);
  });
}

async function throwUp() {
  pointer("pointermove", 400, 400); // into the start circle
  await frames(60); // hold time 0: the board appears on the next frame
  for (let y = 380; y >= 100; y -= 20) pointer("pointermove", 400, y);
  await frames(1000); // feedback
}

test("plays a block with the mouse and sends the results", async () => {
  act(() => mount(<App data={{ configuration: { language: "en-US" }, activity: { settings } }} />));
  click("Next");
  click("Start Game");
  expect(container.textContent).toContain("Set 1 of 1");
  click("Start");
  await throwUp();
  await throwUp();

  expect(posted).toHaveLength(1);
  const result = posted[0];
  expect(result).toMatchObject({ done: true });
  expect(result.static_data).toMatchObject({
    task_version: 2,
    input: "mouse",
    total_trials: 2,
    trials_completed: 2,
    hits: 2,
  });
  expect(result.temporal_slices).toHaveLength(2);
  expect(result.temporal_slices[0]).toMatchObject({ item: 0, level: 1, type: true, target_angle: 90, rotation: 0 });
  expect(result.temporal_slices[0].reaction_time).toBeGreaterThanOrEqual(0);
  expect(container.textContent).toContain("Nice work!");
});

test("the back arrow sends what was done so far, once", async () => {
  act(() => mount(<App data={{ configuration: { language: "en-US" }, activity: { settings } }} />));
  click("Next");
  click("Start Game");
  click("Start");
  await throwUp();
  const back = container.querySelector('button[aria-label="Back"]') as HTMLButtonElement;
  act(() => back.click());
  act(() => back.click());
  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({ clickBack: true });
  expect(posted[0].temporal_slices).toEqual([expect.objectContaining({ item: 0 }), { type: "manual_exit", value: true }]);
});

test("a computer whose browser can ask for motion access still starts with the mouse", () => {
  const original = (window as any).DeviceOrientationEvent;
  (window as any).DeviceOrientationEvent = Object.assign(function DeviceOrientationEvent() {}, {
    requestPermission: () => Promise.resolve("granted"),
  });
  try {
    act(() => mount(<App data={{ configuration: { language: "en-US" }, activity: { settings } }} />));
    click("Next");
    expect(container.textContent).not.toContain("Allow motion access");
    click("Start Game");
    expect(container.textContent).toContain("Set 1 of 1");
  } finally {
    (window as any).DeviceOrientationEvent = original;
  }
});
