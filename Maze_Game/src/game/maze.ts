import { mazeSeeds, seededRandom } from "./random";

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
  stats: MazeStats;
  // Walls merged into straight runs, for drawing and collisions.
  segments: Segment[];
}

const STEPS = [
  { bit: N, opposite: S, dc: 0, dr: -1 },
  { bit: E, opposite: W, dc: 1, dr: 0 },
  { bit: S, opposite: N, dc: 0, dr: 1 },
  { bit: W, opposite: E, dc: -1, dr: 0 },
];

// How hard a maze is to solve by eye. Saved with each result.
export interface MazeStats {
  // Cells on the route, before the goal, with an opening off the route
  decision_points: number;
  // Cells other than the start and goal with only one opening
  dead_ends: number;
  // Moves along the route that take the ball farther from the goal
  away_steps: number;
  // Off-route cells walked by a player who heads for the target at each fork
  // and skips dead ends they can see; the lower of the two directions
  decoy_cells: number;
}

// Each maze is the hardest of this many candidates built from its seed.
export const CANDIDATES = 40;
// Dead ends this deep or shallower can be ruled out at a glance.
const VISIBLE_DEPTH = 3;

// A perfect maze (exactly one route between any two cells). The ball starts in
// the bottom-left corner and the goal is in the top-right corner.
export function generateMaze(cols: number, rows: number, seed: number): Maze {
  const start = { col: 0, row: rows - 1 };
  const goal = { col: cols - 1, row: 0 };
  let best: Pick<Maze, "walls" | "solution" | "stats"> | null = null;
  for (const candidate of mazeSeeds(seed, CANDIDATES)) {
    const walls = carve(cols, rows, start, candidate);
    const solution = shortestPath(cols, rows, walls, start, goal);
    const stats = mazeStats(cols, rows, walls, solution);
    if (!best || harder(stats, best.stats)) best = { walls, solution, stats };
  }
  const { walls, solution, stats } = best as Pick<Maze, "walls" | "solution" | "stats">;
  return { cols, rows, seed, walls, start, goal, solution, stats, segments: wallSegments(cols, rows, walls) };
}

const harder = (a: MazeStats, b: MazeStats) =>
  a.decoy_cells !== b.decoy_cells
    ? a.decoy_cells > b.decoy_cells
    : a.away_steps !== b.away_steps
    ? a.away_steps > b.away_steps
    : a.decision_points > b.decision_points;

// Growing tree: half the time it extends the newest passage, which makes long
// corridors, and otherwise a random one, which makes forks.
export function carve(cols: number, rows: number, start: Cell, seed: number): number[] {
  const random = seededRandom(seed);
  const walls: number[] = new Array(cols * rows).fill(N | E | S | W);
  const visited: boolean[] = new Array(cols * rows).fill(false);
  const active = [start.row * cols + start.col];
  visited[active[0]] = true;
  while (active.length) {
    const k = random() < 0.5 ? active.length - 1 : Math.floor(random() * active.length);
    const current = active[k];
    const col = current % cols;
    const row = Math.floor(current / cols);
    const options = STEPS.filter((s) => {
      const c = col + s.dc;
      const r = row + s.dr;
      return c >= 0 && c < cols && r >= 0 && r < rows && !visited[r * cols + c];
    });
    if (!options.length) {
      active.splice(k, 1);
      continue;
    }
    const step = options[Math.floor(random() * options.length)];
    const next = (row + step.dr) * cols + col + step.dc;
    walls[current] &= ~step.bit;
    walls[next] &= ~step.opposite;
    visited[next] = true;
    active.push(next);
  }
  return walls;
}

// Open neighbors of a cell, in N, E, S, W order.
function links(cols: number, walls: number[], i: number): number[] {
  const col = i % cols;
  const row = Math.floor(i / cols);
  return STEPS.filter((s) => !(walls[i] & s.bit)).map((s) => (row + s.dr) * cols + col + s.dc);
}

const gridDistance = (cols: number, a: number, b: number) =>
  Math.abs((a % cols) - (b % cols)) + Math.abs(Math.floor(a / cols) - Math.floor(b / cols));

export function mazeStats(cols: number, rows: number, walls: number[], solution: Cell[]): MazeStats {
  const route = solution.map((c) => c.row * cols + c.col);
  const onRoute = new Set(route);
  const start = route[0];
  const goal = route[route.length - 1];
  let decisions = 0;
  let away = 0;
  let deadEnds = 0;
  route.slice(0, -1).forEach((i, k) => {
    if (links(cols, walls, i).some((n) => !onRoute.has(n))) decisions += 1;
    if (gridDistance(cols, route[k + 1], goal) > gridDistance(cols, i, goal)) away += 1;
  });
  for (let i = 0; i < cols * rows; i++) {
    if (i !== start && i !== goal && links(cols, walls, i).length === 1) deadEnds += 1;
  }
  const decoys = (from: number, to: number) => greedyWalk(cols, rows, walls, from, to) - (route.length - 1);
  return {
    decision_points: decisions,
    dead_ends: deadEnds,
    away_steps: away,
    decoy_cells: Math.min(decoys(start, goal), decoys(goal, start)),
  };
}

// Cells the greedy player of MazeStats.decoy_cells visits before reaching `to`.
// Ties go in N, E, S, W order.
function greedyWalk(cols: number, rows: number, walls: number[], from: number, to: number): number {
  const memo = new Map<number, number>();
  // Depth of the branch from `parent` into `cell`; Infinity if it leads to `to`.
  const depth = (cell: number, parent: number): number => {
    const key = cell * cols * rows + parent;
    let d = memo.get(key);
    if (d === undefined) {
      const children = links(cols, walls, cell).filter((n) => n !== parent);
      d = cell === to ? Infinity : 1 + Math.max(0, ...children.map((n) => depth(n, cell)));
      memo.set(key, d);
    }
    return d;
  };
  let visited = 0;
  const walk = (cell: number, parent: number): boolean => {
    if (cell === to) return true;
    visited += 1;
    return links(cols, walls, cell)
      .filter((n) => n !== parent && depth(n, cell) > VISIBLE_DEPTH)
      .sort((a, b) => gridDistance(cols, a, to) - gridDistance(cols, b, to))
      .some((n) => walk(n, cell));
  };
  walk(from, -1);
  return visited;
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
