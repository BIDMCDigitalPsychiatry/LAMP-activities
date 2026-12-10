import { describe, expect, test } from "@jest/globals";
import { DEFAULT_POSITIONS, buildPlan, handSequence, normalizeSettings } from "./settings";

describe("normalizeSettings", () => {
  test("uses placeholder defaults", () => {
    expect(normalizeSettings(undefined)).toEqual({
      positions: ["in_lap", "at_shoulder", "touch_nose"],
      hands: "both",
      hand_order: "random",
      duration_s: 10,
      record_raw: true,
    });
  });

  test("keeps known positions in ResearchKit's order and drops the rest", () => {
    expect(normalizeSettings({ positions: ["queen_wave", "bogus", "in_lap", "in_lap"] }).positions).toEqual(["in_lap", "queen_wave"]);
    expect(normalizeSettings({ positions: ["bogus"] }).positions).toEqual(DEFAULT_POSITIONS);
    expect(normalizeSettings({ positions: "in_lap" }).positions).toEqual(DEFAULT_POSITIONS);
  });

  test("clamps the duration and ignores unknown options", () => {
    expect(normalizeSettings({ duration_s: 2, hands: "feet", hand_order: "alphabetical", record_raw: "no" })).toMatchObject({
      duration_s: 5,
      hands: "both",
      hand_order: "random",
      record_raw: true,
    });
    expect(normalizeSettings({ duration_s: 300 }).duration_s).toBe(30);
    expect(normalizeSettings({ duration_s: "" }).duration_s).toBe(10);
    expect(normalizeSettings({ record_raw: false }).record_raw).toBe(false);
  });
});

test("hand order follows the setting, or a coin toss", () => {
  const settings = normalizeSettings({});
  expect(handSequence(settings, () => 0.2)).toEqual(["left", "right"]);
  expect(handSequence(settings, () => 0.8)).toEqual(["right", "left"]);
  expect(handSequence(normalizeSettings({ hand_order: "right_first" }), () => 0.2)).toEqual(["right", "left"]);
  expect(handSequence(normalizeSettings({ hands: "left" }), () => 0.8)).toEqual(["left"]);
});

test("the plan goes through every position for one hand, then the other", () => {
  const settings = normalizeSettings({ positions: ["in_lap", "touch_nose"] });
  expect(buildPlan(settings, ["right", "left"])).toEqual([
    { hand: "right", position: "in_lap" },
    { hand: "right", position: "touch_nose" },
    { hand: "left", position: "in_lap" },
    { hand: "left", position: "touch_nose" },
  ]);
});
