import { expect, test } from "@jest/globals";
import {
  PRESETS,
  buildSchedule,
  legacyBlocks,
  normalizeSettings,
  targetAngles,
} from "./settings";

const count = (values: number[]) =>
  values.reduce((acc: Record<string, number>, v) => ((acc[v] = (acc[v] || 0) + 1), acc), {});

test("a legacy level becomes the original two-block design", () => {
  const s = normalizeSettings({ level: "Hard" });
  expect(s.level).toBe("Hard");
  expect(s.blocks.map((b) => b.trials)).toEqual([50, 50]);
  const rotated = buildSchedule(s).filter((t) => t.block === 1).map((t) => t.rotation);
  expect(count(rotated)).toEqual({ "0": 20, "15": 5, "-15": 5, "30": 5, "-30": 5, "45": 5, "-45": 5 });
});

test("missing settings fall back to Easy", () => {
  const s = normalizeSettings(undefined);
  expect(s.level).toBe("Easy");
  expect(s.blocks).toEqual(legacyBlocks("Easy"));
});

test("blocks are normalized and the level is dropped", () => {
  const s = normalizeSettings({
    level: "Hard",
    blocks: [{ trials: "12", targets: 3, feedback: "bogus", rotations: [10, "x", 200] }],
  });
  expect(s.level).toBeUndefined();
  expect(s.blocks[0]).toMatchObject({ name: "Block 1", trials: 12, targets: 4, feedback: "online", rotations: [10] });
});

test("the adaptation preset uses one fixed rotation", () => {
  const schedule = buildSchedule(normalizeSettings({ blocks: PRESETS.adaptation }));
  expect(schedule).toHaveLength(100);
  expect(count(schedule.filter((t) => t.block === 1).map((t) => t.rotation))).toEqual({ "30": 60 });
  expect(schedule.filter((t) => t.block === 2).every((t) => t.feedback === "none")).toBe(true);
});

test("interleaved rotations fill the rest of the block with unrotated trials", () => {
  const schedule = buildSchedule(normalizeSettings({ blocks: PRESETS.correction }));
  expect(count(schedule.filter((t) => t.block === 1).map((t) => t.rotation))).toEqual({
    "0": 40, "15": 10, "-15": 10, "30": 10, "-30": 10,
  });
});

test("targets are evenly spaced and every position is used before any repeats", () => {
  const s = normalizeSettings({ blocks: [{ trials: 8, targets: 4, target_angle: 90 }] });
  expect(targetAngles(s.blocks[0])).toEqual([90, 180, 270, 0]);
  const schedule = buildSchedule(s).map((t) => t.target_angle);
  expect(new Set(schedule.slice(0, 4)).size).toBe(4);
  expect(new Set(schedule.slice(4, 8)).size).toBe(4);
});
