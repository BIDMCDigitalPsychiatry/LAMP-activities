import { expect, test } from "@jest/globals";
import { angleOf, crossing, distance, polar, rotateAround, wrapDegrees } from "./geometry";

const origin = { x: 100, y: 100 };
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

test("angles are counterclockwise from the right, as seen on screen", () => {
  close(angleOf(origin, { x: 150, y: 100 }), 0);
  close(angleOf(origin, { x: 100, y: 50 }), 90);
  close(angleOf(origin, { x: 50, y: 100 }), 180);
  close(angleOf(origin, { x: 100, y: 150 }), -90);
});

test("polar and angleOf agree", () => {
  const p = polar(origin, 30, 80);
  close(angleOf(origin, p), 30);
  close(distance(origin, p), 80);
});

test("a positive rotation turns movement counterclockwise", () => {
  const p = rotateAround(origin, { x: 150, y: 100 }, 90);
  close(p.x, 100);
  close(p.y, 50);
  close(angleOf(origin, rotateAround(origin, polar(origin, 45, 60), 30)), 75);
});

test("wrapDegrees keeps angles in (-180, 180]", () => {
  expect(wrapDegrees(190)).toBe(-170);
  expect(wrapDegrees(-190)).toBe(170);
  expect(wrapDegrees(-180)).toBe(180);
  expect(wrapDegrees(30)).toBe(30);
});

test("crossing finds where a segment reaches the radius", () => {
  const p = crossing(origin, { x: 100, y: 90 }, { x: 100, y: 0 }, 50);
  close(p.x, 100);
  close(p.y, 50);
  const q = crossing(origin, { x: 130, y: 100 }, { x: 160, y: 140 }, 50);
  close(distance(origin, q), 50);
});
