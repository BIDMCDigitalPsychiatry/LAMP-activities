import { expect, test } from "@jest/globals";
import { averageTilt, screenTilt, tiltToPoint } from "./tiltPointer";

test("device tilt is rotated into screen axes", () => {
  const s = { pitch: 10, roll: 20 };
  expect(screenTilt({ ...s, screenAngle: 0 })).toEqual({ x: 20, y: 10 });
  expect(screenTilt({ ...s, screenAngle: 90 })).toEqual({ x: 10, y: -20 });
  expect(screenTilt({ ...s, screenAngle: 180 })).toEqual({ x: -20, y: -10 });
  expect(screenTilt({ ...s, screenAngle: 270 })).toEqual({ x: -10, y: 20 });
});

test("calibration averages the samples", () => {
  expect(averageTilt([{ x: 1, y: 2 }, { x: 3, y: 6 }])).toEqual({ x: 2, y: 4 });
  expect(averageTilt([])).toBeNull();
});

test("the point follows tilt from the neutral position and stays on screen", () => {
  const m = { origin: { x: 200, y: 300 }, reach: 150, degreesToReach: 15, sensitivity: 1, width: 400, height: 600 };
  const neutral = { x: 5, y: 40 };
  expect(tiltToPoint(neutral, neutral, m)).toEqual({ x: 200, y: 300 });
  expect(tiltToPoint({ x: 20, y: 40 }, neutral, m)).toEqual({ x: 350, y: 300 });
  expect(tiltToPoint({ x: 5, y: 25 }, neutral, m)).toEqual({ x: 200, y: 150 });
  expect(tiltToPoint({ x: 5, y: 25 }, neutral, { ...m, sensitivity: 2 })).toEqual({ x: 200, y: 0 });
  expect(tiltToPoint({ x: 90, y: 40 }, neutral, m)).toEqual({ x: 400, y: 300 });
});
