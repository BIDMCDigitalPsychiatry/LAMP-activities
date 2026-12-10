import { describe, expect, test } from "@jest/globals";
import { E, N, S, W, generateMaze, wallSegments } from "./maze";

const OPEN = [
  { bit: N, dc: 0, dr: -1 },
  { bit: E, dc: 1, dr: 0 },
  { bit: S, dc: 0, dr: 1 },
  { bit: W, dc: -1, dr: 0 },
];

describe("generateMaze", () => {
  const cases = [
    [4, 6, 1],
    [5, 7, 42],
    [9, 13, 123456],
    [9, 13, 2147483647],
  ];

  test.each(cases)("%ix%i (seed %i) is a perfect maze", (cols, rows, seed) => {
    const maze = generateMaze(cols, rows, seed);
    // Every cell is reachable, through exactly cells - 1 passages (a tree).
    const seen = new Set([maze.start.row * cols + maze.start.col]);
    const queue = [...seen];
    let passages = 0;
    for (let i = 0; i < queue.length; i++) {
      const col = queue[i] % cols;
      const row = Math.floor(queue[i] / cols);
      for (const o of OPEN) {
        if (maze.walls[queue[i]] & o.bit) continue;
        const next = (row + o.dr) * cols + col + o.dc;
        expect(next).toBeGreaterThanOrEqual(0);
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
          passages++;
        }
      }
    }
    expect(seen.size).toBe(cols * rows);
    expect(passages).toBe(cols * rows - 1);
    // The outside is closed.
    for (let c = 0; c < cols; c++) {
      expect(maze.walls[c] & N).toBeTruthy();
      expect(maze.walls[(rows - 1) * cols + c] & S).toBeTruthy();
    }
    for (let r = 0; r < rows; r++) {
      expect(maze.walls[r * cols] & W).toBeTruthy();
      expect(maze.walls[r * cols + cols - 1] & E).toBeTruthy();
    }
  });

  test("starts bottom left, ends top right, and the route follows open passages", () => {
    const maze = generateMaze(7, 10, 99);
    expect(maze.start).toEqual({ col: 0, row: 9 });
    expect(maze.goal).toEqual({ col: 6, row: 0 });
    expect(maze.solution[0]).toEqual(maze.start);
    expect(maze.solution[maze.solution.length - 1]).toEqual(maze.goal);
    for (let i = 1; i < maze.solution.length; i++) {
      const a = maze.solution[i - 1];
      const b = maze.solution[i];
      const step = OPEN.find((o) => o.dc === b.col - a.col && o.dr === b.row - a.row);
      expect(step).toBeTruthy();
      expect(maze.walls[a.row * 7 + a.col] & step.bit).toBe(0);
    }
    // At least the corner-to-corner distance.
    expect(maze.solution.length - 1).toBeGreaterThanOrEqual(6 + 9);
  });

  test("the same seed gives the same maze, and different seeds differ", () => {
    expect(generateMaze(6, 8, 5).walls).toEqual(generateMaze(6, 8, 5).walls);
    expect(generateMaze(6, 8, 5).walls).not.toEqual(generateMaze(6, 8, 6).walls);
  });
});

test("wallSegments merges walls into straight runs", () => {
  // A 2x1 grid with no wall between the cells: top, bottom, left and right only.
  const segments = wallSegments(2, 1, [N | S | W, N | S | E]);
  expect(segments).toEqual([
    { x1: 0, y1: 0, x2: 2, y2: 0 },
    { x1: 0, y1: 1, x2: 2, y2: 1 },
    { x1: 0, y1: 0, x2: 0, y2: 1 },
    { x1: 2, y1: 0, x2: 2, y2: 1 },
  ]);
});
