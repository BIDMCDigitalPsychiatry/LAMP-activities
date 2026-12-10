import { describe, expect, test } from "@jest/globals";
import { LIMITS, SIZES, buildSchedule, mazeSize, normalizeSettings } from "./settings";

describe("normalizeSettings", () => {
  test("uses placeholder defaults", () => {
    expect(normalizeSettings(undefined)).toEqual({
      mazes: 6,
      difficulty: "progressive",
      maze_set: "random",
      input: "tilt",
      tilt_sensitivity: 1,
      max_maze_ms: 120000,
      record_paths: false,
    });
  });

  test("clamps numbers and ignores unknown options", () => {
    expect(
      normalizeSettings({ mazes: 500, difficulty: "extreme", maze_set: "Z", input: "voice", tilt_sensitivity: 99, max_maze_ms: 5, record_paths: "yes" })
    ).toEqual({
      mazes: LIMITS.mazes,
      difficulty: "progressive",
      maze_set: "random",
      input: "tilt",
      tilt_sensitivity: 4,
      max_maze_ms: 10000,
      record_paths: false,
    });
  });

  test("blank fields from a settings form use the defaults", () => {
    expect(normalizeSettings({ mazes: "", tilt_sensitivity: null, max_maze_ms: true })).toMatchObject({
      mazes: 6,
      tilt_sensitivity: 1,
      max_maze_ms: 120000,
    });
  });

  test("reads the first version's level count", () => {
    expect(normalizeSettings({ level: 12 }).mazes).toBe(12);
    expect(normalizeSettings({ level: 12, mazes: 3 }).mazes).toBe(3);
  });
});

describe("maze sizes", () => {
  const sizes = (raw: object) => {
    const s = normalizeSettings(raw);
    return Array.from({ length: s.mazes }, (_, i) => mazeSize(s, i));
  };

  test("progressive runs from the smallest size to the largest", () => {
    expect(sizes({ mazes: 6 })).toEqual(SIZES);
    expect(sizes({ mazes: 3 })).toEqual([SIZES[0], SIZES[3], SIZES[5]]);
    expect(sizes({ mazes: 12 }).filter((s, i, all) => all.indexOf(s) === i)).toEqual(SIZES);
    expect(sizes({ mazes: 1 })).toEqual([SIZES[0]]);
  });

  test("a fixed difficulty uses one size", () => {
    expect(sizes({ mazes: 2, difficulty: "easy" })).toEqual([SIZES[1], SIZES[1]]);
    expect(sizes({ mazes: 2, difficulty: "hard" })).toEqual([SIZES[5], SIZES[5]]);
  });
});

test("a session seed gives the same mazes every time, each with its own seed", () => {
  const s = normalizeSettings({ mazes: 4 });
  const schedule = buildSchedule(s, 2002);
  expect(buildSchedule(s, 2002)).toEqual(schedule);
  expect(new Set(schedule.map((m) => m.seed)).size).toBe(4);
  expect(buildSchedule(s, 3003)).not.toEqual(schedule);
});
