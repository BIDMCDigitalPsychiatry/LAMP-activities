import { expect, test } from "@jest/globals";
import { BALL_RADIUS, WALL_HALF_WIDTH, moveBall } from "./physics";

const CLEARANCE = BALL_RADIUS + WALL_HALF_WIDTH;
const floor = [{ x1: 0, y1: 1, x2: 3, y2: 1 }];

test("a wall stops the ball at its clearance", () => {
  const { pos, normals } = moveBall({ x: 1.5, y: 1 - CLEARANCE - 0.005 }, { x: 0, y: 0.02 }, floor);
  expect(pos.y).toBeCloseTo(1 - CLEARANCE);
  expect(normals).toEqual([{ x: 0, y: -1 }]);
});

test("the ball slides along a wall it is pushed into", () => {
  const { pos } = moveBall({ x: 1.5, y: 1 - CLEARANCE }, { x: 0.02, y: 0.02 }, floor);
  expect(pos.x).toBeCloseTo(1.52);
  expect(pos.y).toBeCloseTo(1 - CLEARANCE);
});

test("the ball rolls around the end of a wall", () => {
  const { pos, normals } = moveBall({ x: 3.2, y: 1 - 0.1 }, { x: -0.02, y: 0 }, floor);
  expect(Math.hypot(pos.x - 3, pos.y - 1)).toBeCloseTo(CLEARANCE);
  expect(normals[0].x).toBeGreaterThan(0);
});

test("free movement is untouched", () => {
  expect(moveBall({ x: 1, y: 0.4 }, { x: 0.01, y: -0.01 }, floor)).toEqual({ pos: { x: 1.01, y: 0.39 }, normals: [] });
});
