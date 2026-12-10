import { expect, test } from "@jest/globals";
import { DEAD_ZONE, KEYBOARD_SPEED, MAX_SPEED, TILT_FOR_MAX_SPEED, followVelocity, keyboardVelocity, tiltVelocity } from "./control";

const neutral = { x: 2, y: 35 };

test("a steady hand inside the dead zone keeps the ball still", () => {
  expect(tiltVelocity({ x: 2 + DEAD_ZONE * 0.9, y: 35 }, neutral, 1)).toEqual({ x: 0, y: 0 });
});

test("the ball rolls toward the lowered side, capped at full speed", () => {
  const right = tiltVelocity({ x: 2 + TILT_FOR_MAX_SPEED / 2, y: 35 }, neutral, 1);
  expect(right.x).toBeGreaterThan(0);
  expect(right.x).toBeLessThan(MAX_SPEED);
  expect(right.y).toBe(0);
  const down = tiltVelocity({ x: 2, y: 35 + 60 }, neutral, 1);
  expect(down).toEqual({ x: 0, y: MAX_SPEED });
});

test("sensitivity scales speed below the cap", () => {
  const tilt = { x: 2, y: 35 - 8 };
  expect(tiltVelocity(tilt, neutral, 2).y).toBeCloseTo(2 * tiltVelocity(tilt, neutral, 1).y);
});

test("pointer control slows near the target and stops on it", () => {
  expect(followVelocity({ x: 1, y: 1 }, { x: 1.01, y: 1 })).toEqual({ x: 0, y: 0 });
  expect(followVelocity({ x: 1, y: 1 }, { x: 1, y: 6 })).toEqual({ x: 0, y: MAX_SPEED });
  expect(followVelocity({ x: 1, y: 1 }, { x: 1.2, y: 1 }).x).toBeLessThan(MAX_SPEED);
});

test("diagonal keys don't go faster", () => {
  const v = keyboardVelocity({ left: false, right: true, up: true, down: false });
  expect(Math.hypot(v.x, v.y)).toBeCloseTo(KEYBOARD_SPEED);
  expect(v.x).toBeGreaterThan(0);
  expect(v.y).toBeLessThan(0);
  expect(keyboardVelocity({ left: true, right: true, up: false, down: false })).toEqual({ x: 0, y: 0 });
});
