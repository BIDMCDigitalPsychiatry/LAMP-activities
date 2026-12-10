import { seededRandom } from "./random";

// Grid mazes in cell units: cell (col, row) spans x col..col+1 and y row..row+1,
// with row 0 at the top.

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

export interface Cell {
  col: number;
  row: number;
}

// Axis-aligned, in cell units.
export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Maze {
  cols: number;
  rows: number;
  seed: number;
  // Walls of each cell (index row * cols + col), as N/E/S/W bits.
  walls: number[];
  start: Cell;
  goal: Cell;
  // Shortest route from start to goal, both included.
  solution: Cell[];
  // Walls merged into straight runs, for drawing and collisions.
  segments: Segment[];
}

const STEPS = [
  { bit: N, opposite: S, dc: 0, dr: -1 },
  { bit: E, opposite: W, dc: 1, dr: 0 },
  { bit: S, opposite: N, dc: 0, dr: 1 },
  { bit: W, opposite: E, dc: -1, dr: 0 },
];

// A perfect maze (exactly one route between any two cells) carved by a
// depth-first search, which gives long, winding corridors. The ball starts in
// the bottom-left corner and the goal is in the top-right corner.
export function generateMaze(cols: number, rows: number, seed: number): Maze {
  const random = seededRandom(seed);
  const walls: number[] = new Array(cols * rows).fill(N | E | S | W);
  const visited: boolean[] = new Array(cols * rows).fill(false);
  const start = { col: 0, row: rows - 1 };
  const goal = { col: cols - 1, row: 0 };
  const stack = [start.row * cols + start.col];
  visited[stack[0]] = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const col = current % cols;
    const row = Math.floor(current / cols);
    const options = STEPS.filter((s) => {
      const c = col + s.dc;
      const r = row + s.dr;
      return c >= 0 && c < cols && r >= 0 && r < rows && !visited[r * cols + c];
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const step = options[Math.floor(random() * options.length)];
    const next = (row + step.dr) * cols + col + step.dc;
    walls[current] &= ~step.bit;
    walls[next] &= ~step.opposite;
    visited[next] = true;
    stack.push(next);
  }
  return {
    cols,
    rows,
    seed,
    walls,
    start,
    goal,
    solution: shortestPath(cols, rows, walls, start, goal),
    segments: wallSegments(cols, rows, walls),
  };
}

export function shortestPath(cols: number, rows: number, walls: number[], from: Cell, to: Cell): Cell[] {
  const previous: number[] = new Array(cols * rows).fill(-1);
  const startIndex = from.row * cols + from.col;
  const goalIndex = to.row * cols + to.col;
  previous[startIndex] = startIndex;
  const queue = [startIndex];
  for (let i = 0; i < queue.length && previous[goalIndex] === -1; i++) {
    const current = queue[i];
    const col = current % cols;
    const row = Math.floor(current / cols);
    for (const s of STEPS) {
      if (walls[current] & s.bit) continue;
      const next = (row + s.dr) * cols + col + s.dc;
      if (previous[next] !== -1) continue;
      previous[next] = current;
      queue.push(next);
    }
  }
  if (previous[goalIndex] === -1) return [];
  const path: Cell[] = [];
  for (let i = goalIndex; ; i = previous[i]) {
    path.unshift({ col: i % cols, row: Math.floor(i / cols) });
    if (i === startIndex) break;
  }
  return path;
}

export function wallSegments(cols: number, rows: number, walls: number[]): Segment[] {
  const segments: Segment[] = [];
  const runs = (length: number, present: (i: number) => boolean, add: (from: number, to: number) => void) => {
    let from = -1;
    for (let i = 0; i <= length; i++) {
      if (i < length && present(i)) {
        if (from < 0) from = i;
      } else if (from >= 0) {
        add(from, i);
        from = -1;
      }
    }
  };
  for (let r = 0; r <= rows; r++) {
    runs(
      cols,
      (c) => (r < rows ? (walls[r * cols + c] & N) !== 0 : (walls[(rows - 1) * cols + c] & S) !== 0),
      (from, to) => segments.push({ x1: from, y1: r, x2: to, y2: r })
    );
  }
  for (let c = 0; c <= cols; c++) {
    runs(
      rows,
      (r) => (c < cols ? (walls[r * cols + c] & W) !== 0 : (walls[r * cols + cols - 1] & E) !== 0),
      (from, to) => segments.push({ x1: c, y1: from, x2: c, y2: to })
    );
  }
  return segments;
}

export const cellCenter = (cell: Cell) => ({ x: cell.col + 0.5, y: cell.row + 0.5 });
