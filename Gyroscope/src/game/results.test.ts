import { expect, test } from "@jest/globals";
import { buildResults, newSession } from "./results";
import { TrialResult } from "./engine";
import { buildSchedule, normalizeSettings } from "./settings";

const settings = normalizeSettings({ blocks: [{ trials: 2 }, { trials: 2, feedback: "none" }] });
const schedule = buildSchedule(settings);
const trial = (r: Partial<TrialResult>): TrialResult => ({
  item: 0,
  type: false,
  level: 1,
  value: 0,
  duration: 300,
  target_angle: 90,
  rotation: 0,
  feedback: "online",
  reaction_time: 100,
  movement_time: 200,
  ...r,
});
const base = { settings, schedule, sensorStats: null, timestamp: 1, duration: 2, fields: {} };

test("summarizes hits and errors per block, ignoring timed-out trials' errors", () => {
  const results = [
    trial({ item: 0, type: true, value: 4 }),
    trial({ item: 1, value: -20 }),
    trial({ item: 2, level: 2, value: null, timed_out: true, movement_time: null }),
  ];
  const out = buildResults({ ...base, results, input: "mouse", session: newSession(), exited: false });
  expect(out.static_data).toMatchObject({
    task_version: 2,
    input: "mouse",
    total_trials: 4,
    trials_completed: 3,
    hits: 1,
    hit_rate: 33,
    timed_out: 1,
    mean_abs_error: 12,
    correct_answers: 1,
    wrong_answers: 2,
  });
  expect(out.static_data.blocks).toEqual([
    { name: "Block 1", trials_completed: 2, hits: 1, mean_error: -8, mean_abs_error: 12 },
    { name: "Block 2", trials_completed: 1, hits: 0, mean_error: null, mean_abs_error: null },
  ]);
  expect(out.static_data).not.toHaveProperty("sensor");
  expect(out.static_data).not.toHaveProperty("level");
});

test("an early exit adds the manual-exit entry and the navigation field", () => {
  const out = buildResults({ ...base, results: [], input: "touch", session: newSession(), exited: true, fields: { clickBack: true } });
  expect(out.temporal_slices).toEqual([{ type: "manual_exit", value: true }]);
  expect(out).toMatchObject({ clickBack: true });
});

test("tilt sessions report calibrations, sensor rate and aborted throws", () => {
  const session = { pointerType: null, calibrations: [{ t: 10.4, x: 1.234, y: -5.06, reason: "block" as const }], aborted: { hidden: 1 } };
  const out = buildResults({
    ...base,
    results: [],
    input: "tilt",
    session,
    sensorStats: { count: 600, medianIntervalMs: 16.7, maxGapMs: 40 },
    exited: false,
  });
  expect(out.static_data).toMatchObject({
    aborted_trials: { hidden: 1 },
    sensor: { calibrations: [{ t: 10, x: 1.2, y: -5.1, reason: "block" }], samples: 600, median_interval_ms: 16.7, max_gap_ms: 40 },
  });
});

test("the legacy level is echoed when it was used", () => {
  const legacy = normalizeSettings({ level: "Medium" });
  const out = buildResults({ ...base, settings: legacy, schedule: buildSchedule(legacy), results: [], input: "mouse", session: newSession(), exited: false });
  expect(out.static_data).toMatchObject({ level: "Medium" });
});
