import { expect, test } from "@jest/globals";
import { GameEvent, GameState, TrialResult, createState, layout, startBlock, step } from "./engine";
import { Point, polar } from "./geometry";
import { buildSchedule, normalizeSettings } from "./settings";

const L = layout(800, 800);
const settings = normalizeSettings({
  record_paths: true,
  blocks: [
    { trials: 2, targets: 1, target_angle: 90, rotation_mode: "fixed", rotation: 30 },
    { trials: 1, targets: 1, target_angle: 0, feedback: "none" },
  ],
});
const schedule = buildSchedule(settings);

function run(g: GameState, now: { t: number }, hand: Point | null, events: GameEvent[]) {
  events.push(...step(g, now.t, hand, L, schedule, settings, "mouse"));
  now.t += 16;
}

// Holds at the start, then moves in a straight line at `angle` until the trial ends.
function throwAt(g: GameState, now: { t: number }, angle: number, events: GameEvent[]): TrialResult {
  const before = events.length;
  for (let i = 0; i < 40 && g.phase !== "reach"; i++) run(g, now, L.start, events);
  for (let r = 20; g.phase === "reach"; r += 20) run(g, now, polar(L.start, angle, r), events);
  const trials = events.slice(before).filter((e) => e.kind === "trial");
  expect(trials).toHaveLength(1);
  return (trials[0] as any).result;
}

function waitForFeedback(g: GameState, now: { t: number }, events: GameEvent[]) {
  while (g.phase === "feedback") run(g, now, L.start, events);
}

test("a rotated throw lands rotated, and aiming against the rotation hits", () => {
  const g = createState();
  const now = { t: 1000 };
  const events: GameEvent[] = [];
  startBlock(g, now.t);

  const straight = throwAt(g, now, 90, events);
  expect(straight).toMatchObject({ item: 0, level: 1, target_angle: 90, rotation: 30, type: false, feedback: "online" });
  expect(straight.value).toBeCloseTo(30, 0);
  expect(straight.reaction_time).toBeGreaterThan(0);
  expect(straight.movement_time).toBeGreaterThan(0);
  expect(straight.path.length).toBeGreaterThan(5);

  waitForFeedback(g, now, events);
  const corrected = throwAt(g, now, 60, events);
  expect(corrected).toMatchObject({ item: 1, type: true });
  expect(corrected.value).toBeCloseTo(0, 0);
});

test("blocks pause for a break, then the game reports done", () => {
  const g = createState();
  const now = { t: 1000 };
  const events: GameEvent[] = [];
  startBlock(g, now.t);
  throwAt(g, now, 90, events);
  waitForFeedback(g, now, events);
  throwAt(g, now, 90, events);
  waitForFeedback(g, now, events);
  expect(g.phase).toBe("break");
  expect(events.filter((e) => e.kind === "break")).toEqual([{ kind: "break", block: 1 }]);

  startBlock(g, now.t);
  const last = throwAt(g, now, 0, events);
  expect(last).toMatchObject({ item: 2, level: 2, rotation: 0, feedback: "none", type: true });
  waitForFeedback(g, now, events);
  expect(g.phase).toBe("done");
  expect(events[events.length - 1]).toEqual({ kind: "done" });
});

test("leaving the start circle during the hold restarts the search", () => {
  const g = createState();
  const now = { t: 1000 };
  const events: GameEvent[] = [];
  startBlock(g, now.t);
  run(g, now, L.start, events);
  expect(g.phase).toBe("hold");
  run(g, now, polar(L.start, 0, L.startRadius * 2), events);
  expect(g.phase).toBe("search");
});

test("a slow throw sets the move-faster warning", () => {
  const g = createState();
  const now = { t: 1000 };
  const events: GameEvent[] = [];
  startBlock(g, now.t);
  for (let i = 0; i < 40 && g.phase !== "reach"; i++) run(g, now, L.start, events);
  // Creep outward slowly: 2 px per frame.
  for (let r = 2; g.phase === "reach"; r += 2) run(g, now, polar(L.start, 90, r), events);
  expect(g.tooSlowUntil).toBeGreaterThan(now.t);
});
