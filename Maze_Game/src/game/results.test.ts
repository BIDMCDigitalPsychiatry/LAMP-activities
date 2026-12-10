import { expect, test } from "@jest/globals";
import { buildResults, newSession } from "./results";
import { MazeResult } from "./engine";
import { buildSchedule, normalizeSettings } from "./settings";

const settings = normalizeSettings({ mazes: 3 });
const schedule = buildSchedule(settings, 1001);
const maze = (i: number, done: boolean, value: number, hits: number, wrongTurns = 0): MazeResult => ({
  item: i,
  level: i + 1,
  type: done,
  value: done ? value : null,
  duration: value,
  cols: schedule[i].cols,
  rows: schedule[i].rows,
  seed: schedule[i].seed,
  route_length: 10,
  decision_points: 4,
  dead_ends: 6,
  away_steps: 2,
  decoy_cells: 3,
  distance: 11.5,
  wall_hits: hits,
  wrong_turns: wrongTurns,
  off_route_cells: wrongTurns * 2,
  reaction_time: 300,
  pauses: 0,
  ...(done ? {} : { timed_out: true as const }),
});

const base = {
  settings,
  schedule,
  seed: 1001,
  device: { type: "phone" as const, os: "iOS", os_version: "17.2", screen_width: 390, screen_height: 844 },
  sensorStats: null,
  timestamp: 1700000000000,
  duration: 90000,
  exited: false,
  fields: { done: true },
};

test("summarizes completed and timed-out mazes", () => {
  const payload = buildResults({
    ...base,
    results: [maze(0, true, 8000, 2, 0), maze(1, true, 12001, 3, 1), maze(2, false, 120000, 6, 3)],
    input: "touch",
    session: { ...newSession(), pauses: { hidden: 1 } },
  });
  expect(payload).toMatchObject({ timestamp: 1700000000000, duration: 90000, done: true });
  expect(payload.static_data).toEqual({
    task_version: 2,
    input: "touch",
    device: base.device,
    settings,
    seed: 1001,
    total_mazes: 3,
    mazes_played: 3,
    mazes_completed: 2,
    timed_out: 1,
    mean_time_ms: 10001,
    mean_wall_hits: 3.7,
    mean_wrong_turns: 1.3,
    pauses: { hidden: 1 },
    correct_answers: 2,
    wrong_answers: 1,
    total_questions: 3,
    score: 67,
    point: 2,
  });
  expect(payload.temporal_slices).toHaveLength(3);
});

test("tilt sessions report calibrations and the sensor rate; an exit is marked", () => {
  const session = newSession();
  session.calibrations.push({ t: 1234.56, x: 0.04, y: 31.27, reason: "maze" });
  const payload = buildResults({
    ...base,
    results: [maze(0, true, 8000, 0)],
    input: "tilt",
    session,
    sensorStats: { count: 900, medianIntervalMs: 16.7, maxGapMs: 40 },
    exited: true,
    fields: { clickBack: true },
  });
  expect(payload.static_data.sensor).toEqual({
    calibrations: [{ t: 1235, x: 0, y: 31.3, reason: "maze" }],
    samples: 900,
    median_interval_ms: 16.7,
    max_gap_ms: 40,
  });
  expect(payload.temporal_slices[1]).toEqual({ type: "manual_exit", value: true });
  expect(payload).toMatchObject({ clickBack: true });
});

test("nothing played", () => {
  const payload = buildResults({ ...base, results: [], input: "mouse", session: newSession(), exited: true, fields: {} });
  expect(payload.static_data).toMatchObject({ mazes_played: 0, mean_time_ms: null, mean_wall_hits: null, mean_wrong_turns: null, score: 0 });
});

test("with both inputs, distance per input is totaled and the sensor is reported", () => {
  const both = normalizeSettings({ mazes: 3, input: "both" });
  const payload = buildResults({
    ...base,
    settings: both,
    results: [
      { ...maze(0, true, 8000, 0), input_distance: { tilt: 4.25, touch: 7.1 } },
      { ...maze(1, true, 9000, 0), input_distance: { tilt: 2.5 } },
    ],
    input: "both",
    session: newSession(),
    sensorStats: { count: 500, medianIntervalMs: 16.7, maxGapMs: 30 },
  });
  expect(payload.static_data.input_distance).toEqual({ tilt: 6.75, touch: 7.1 });
  expect(payload.static_data.sensor).toMatchObject({ samples: 500 });
});
