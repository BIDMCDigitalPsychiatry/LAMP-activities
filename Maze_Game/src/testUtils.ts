import { jest } from "@jest/globals";
import { BALL_RADIUS, Vec } from "./game/physics";
import { Layout, mazeLayout, toCells } from "./game/layout";
import { Maze, generateMaze } from "./game/maze";
import { SET_SEEDS, buildSchedule, normalizeSettings } from "./game/settings";

// Test helpers: a fake canvas that remembers where the ball was drawn, so a
// test can steer it the way a participant watching the screen would.

export const WIDTH = 400;
export const HEIGHT = 700;

export function fakeCanvas() {
  let arcs: { x: number; y: number; r: number }[] = [];
  const noop = () => {};
  const ctx = new Proxy(
    {},
    {
      get: (_, key) =>
        key === "measureText" ? () => ({ width: 10 }) : key === "arc" ? (x: number, y: number, r: number) => arcs.push({ x, y, r }) : noop,
    }
  );
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
  jest.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT, x: 0, y: 0, toJSON: noop,
  } as DOMRect);
  return {
    // The ball's last drawn position, in cells.
    ball(L: Layout): Vec | null {
      const drawn = arcs.filter((a) => Math.abs(a.r - BALL_RADIUS * L.cell) < 0.01);
      arcs = [];
      return drawn.length ? toCells(L, drawn[drawn.length - 1]) : null;
    },
  };
}

// The first maze of fixed set A.
export function firstMaze(raw: object): { maze: Maze; L: Layout } {
  const spec = buildSchedule(normalizeSettings(raw), SET_SEEDS.A)[0];
  const maze = generateMaze(spec.cols, spec.rows, spec.seed);
  return { maze, L: mazeLayout(WIDTH, HEIGHT, maze) };
}
