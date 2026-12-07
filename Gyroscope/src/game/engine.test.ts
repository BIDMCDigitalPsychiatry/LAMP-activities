import { expect, test } from "@jest/globals";
import { Context, GameEvent, GameState, TrialResult, abortTrial, createState, dartPosition, input, layout, startBlock, tick } from "./engine";
import { polar } from "./geometry";
import { buildSchedule, normalizeSettings } from "./settings";

const L = layout(800, 800); // start (400, 400), reach 256, start radius 28, board radius 52
const settings = normalizeSettings({
  record_paths: true,
  blocks: [
    { trials: 2, targets: 1, target_angle: 90, rotation_mode: "fixed", rotation: 30 },
    { trials: 1, targets: 1, target_angle: 0, feedback: "none" },
  ],
});
const ctx: Context = { L, schedule: buildSchedule(settings), settings, input: "mouse" };

function begin(): GameState {
  const g = createState();
  startBlock(g);
  return g;
}

// Holds at `hand` from time t, then ticks until the board appears. Returns the go time.
function holdUntilGo(g: GameState, t: number, hand = L.start): number {
  input(g, { t, ...L.start }, ctx);
  if (hand !== L.start) input(g, { t: t + 1, ...hand }, ctx);
  const go = t + settings.hold_time_ms;
  tick(g, go, ctx);
  expect(g.phase).toBe("reach");
  return go;
}

// Moves outward at `angle`, 40 px every 10 ms, until the throw ends.
function throwAt(g: GameState, go: number, angle: number, events: GameEvent[]): TrialResult {
  for (let i = 1; g.phase === "reach" && i < 50; i++) {
    events.push(...input(g, { t: go + 200 + i * 10, ...polar(L.start, angle, i * 40) }, ctx));
  }
  const trials = events.filter((e) => e.kind === "trial");
  return (trials[trials.length - 1] as any).result;
}

test("a rotated throw lands rotated, and aiming against the rotation hits", () => {
  const g = begin();
  const events: GameEvent[] = [];
  const straight = throwAt(g, holdUntilGo(g, 1000), 90, events);
  expect(straight).toMatchObject({ item: 0, level: 1, target_angle: 90, rotation: 30, type: false, value: 30 });
  expect(straight.path.length).toBeGreaterThan(5);
  tick(g, 10000, ctx);
  const corrected = throwAt(g, holdUntilGo(g, 11000), 60, events);
  expect(corrected).toMatchObject({ item: 1, type: true, value: 0 });
});

test("timing comes from the samples' timestamps, with the landing time interpolated", () => {
  const g = begin();
  const go = holdUntilGo(g, 1000); // board appears at 1500
  const events: GameEvent[] = [];
  input(g, { t: 1600, ...polar(L.start, 60, 0) }, ctx);
  input(g, { t: 1700, ...polar(L.start, 60, 20) }, ctx); // within the start radius: no onset yet
  for (let i = 1; g.phase === "reach"; i++) {
    events.push(...input(g, { t: 1700 + i * 10, ...polar(L.start, 60, 20 + i * 40) }, ctx));
  }
  // Onset at 1710 (60 px out). The landing at 256 px falls 90% of the way between 220 px (1750) and 260 px (1760).
  const result = (events[0] as any).result as TrialResult;
  expect(go).toBe(1500);
  expect(result).toMatchObject({ reaction_time: 210, movement_time: 49, duration: 259 });
});

test("a hand resting near the edge of the start circle doesn't fake a fast reaction", () => {
  const g = begin();
  holdUntilGo(g, 1000, polar(L.start, 0, L.startRadius * 1.2));
  input(g, { t: 1510, ...polar(L.start, 0, L.startRadius * 1.25) }, ctx);
  expect(g.onsetTime).toBe(0);
});

test("jumps and lost input drop the throw instead of recording it", () => {
  const g = begin();
  holdUntilGo(g, 1000);
  expect(input(g, { t: 1510, ...polar(L.start, 90, L.reach) }, ctx)).toEqual([{ kind: "aborted", reason: "jump" }]);
  expect(g.phase).toBe("search");
  holdUntilGo(g, 2000);
  expect(input(g, null, ctx)).toEqual([{ kind: "aborted", reason: "input_lost" }]);
  expect(g.aborted).toEqual({ jump: 1, input_lost: 1 });
  expect(g.trial).toBe(0);
});

test("a throw that never reaches the board times out as a miss", () => {
  const g = begin();
  const go = holdUntilGo(g, 1000);
  const [event] = tick(g, go + settings.max_trial_ms, ctx);
  expect((event as any).result).toMatchObject({ type: false, value: null, timed_out: true, movement_time: null });
  expect(g.phase).toBe("feedback");
});

test("the dart stays at the start until the throw begins", () => {
  const g = begin();
  holdUntilGo(g, 1000);
  input(g, { t: 1510, ...polar(L.start, 90, 10) }, ctx);
  expect(dartPosition(g, ctx)).toEqual(L.start);
  input(g, { t: 1520, ...polar(L.start, 90, 60) }, ctx);
  const p = dartPosition(g, ctx);
  expect(Math.atan2(L.start.y - p.y, p.x - L.start.x) * (180 / Math.PI)).toBeCloseTo(120, 6);
});

test("a slow throw shows the move-faster warning", () => {
  const g = begin();
  const go = holdUntilGo(g, 1000);
  for (let i = 1; g.phase === "reach"; i++) input(g, { t: go + i * 50, ...polar(L.start, 90, i * 10) }, ctx);
  expect(g.tooSlowUntil).toBeGreaterThan(g.feedbackSince);
});

test("blocks pause for a break, then the game reports done", () => {
  const g = begin();
  const events: GameEvent[] = [];
  throwAt(g, holdUntilGo(g, 1000), 90, events);
  events.push(...tick(g, 5000, ctx));
  throwAt(g, holdUntilGo(g, 6000), 90, events);
  events.push(...tick(g, 10000, ctx));
  expect(g.phase).toBe("break");
  expect(events.filter((e) => e.kind === "break")).toEqual([{ kind: "break", block: 1 }]);
  startBlock(g);
  const last = throwAt(g, holdUntilGo(g, 11000), 0, events);
  expect(last).toMatchObject({ item: 2, level: 2, rotation: 0, feedback: "none", type: true });
  expect(tick(g, 20000, ctx)).toEqual([{ kind: "done" }]);
});

test("aborting during the hold restarts the search without counting it", () => {
  const g = begin();
  input(g, { t: 1000, ...L.start }, ctx);
  expect(g.phase).toBe("hold");
  expect(abortTrial(g, "hidden")).toEqual([]);
  expect(g.phase).toBe("search");
  expect(g.aborted).toEqual({});
});
