import { GameSettings, MazeSpec } from "./settings";
import { Maze, MazeStats, cellCenter, generateMaze } from "./maze";
import { Vec, moveBall } from "./physics";
import { followVelocity } from "./control";

// The ball is simulated in fixed steps on the clock of the input events
// (performance.now()), and each command takes effect at its own timestamp, so
// maze times don't depend on the screen's frame rate.

export type InputMode = "tilt" | "mouse" | "touch" | "pen" | "keyboard";
export type Phase = "break" | "ready" | "play" | "feedback" | "done";
export type PauseReason = "hidden" | "rotated" | "sensor";

export type Command =
  | { t: number; kind: "stop" }
  // Target velocity, in cells per second.
  | { t: number; kind: "velocity"; x: number; y: number; source?: InputMode }
  // Point to roll toward, in cells.
  | { t: number; kind: "follow"; x: number; y: number; source?: InputMode };

export interface MazeResult extends MazeStats {
  // Maze index, starting at 0
  item: number;
  // Maze number, starting at 1
  level: number;
  // Reached the goal
  type: boolean;
  // Time to reach the goal in ms, excluding pauses; null if timed out
  value: number | null;
  duration: number;
  cols: number;
  rows: number;
  seed: number;
  // Cell-to-cell moves on the shortest route
  route_length: number;
  // Distance the ball rolled, in cells
  distance: number;
  wall_hits: number;
  // Times the ball left the route for a side branch
  wrong_turns: number;
  // Different cells off the route the ball entered
  off_route_cells: number;
  reaction_time: number | null;
  pauses: number;
  // Only with the "both" input setting: cells rolled under each input
  input_distance?: Partial<Record<InputMode, number>>;
  // Size of a cell on screen, in CSS pixels. Added by the game screen.
  cell_px?: number;
  timed_out?: true;
  path?: number[][];
}

const STEPS_PER_SECOND = 240;
export const STEP_MS = 1000 / STEPS_PER_SECOND;
export const FEEDBACK_MS = 900;
export const TIMEOUT_FEEDBACK_MS = 1600;
// How quickly the ball's speed follows the input.
const RESPONSE_MS = 120;
// After a stall longer than this (a frozen tab), the lost time isn't simulated.
const MAX_CATCH_UP_MS = 250;
const GOAL_DISTANCE = 0.3;
const ONSET_DISTANCE = 0.2;
// Slower contacts are slides along a wall, not hits.
const HIT_SPEED = 0.5;
const PATH_INTERVAL_MS = 50;
// The ball enters a cell once its center is this far inside it.
const CELL_MARGIN = 0.2;

const STOP: Command = { t: 0, kind: "stop" };

export interface GameState {
  phase: Phase;
  index: number;
  maze: Maze | null;
  ball: Vec;
  velocity: Vec;
  command: Command;
  queue: Command[];
  // The time, on the input clock, the simulation has reached.
  clock: number;
  // Steps simulated on this maze, and the time they cover, excluding pauses.
  steps: number;
  elapsed: number;
  onset: number | null;
  distance: number;
  // The input of the latest command that moved the ball, and its distance.
  source: InputMode | null;
  inputDistance: Partial<Record<InputMode, number>>;
  wallHits: number;
  touching: boolean;
  onRoute: boolean[];
  cell: number;
  wrongTurns: number;
  offRoute: Set<number>;
  pauses: number;
  path: number[][];
  nextPathAt: number;
  reached: boolean;
  feedbackUntil: number;
}

export type GameEvent = { kind: "maze"; result: MazeResult } | { kind: "break"; index: number } | { kind: "done" };

export interface Context {
  schedule: MazeSpec[];
  settings: GameSettings;
}

export const createState = (): GameState => ({
  phase: "break",
  index: 0,
  maze: null,
  ball: { x: 0, y: 0 },
  velocity: { x: 0, y: 0 },
  command: STOP,
  queue: [],
  clock: 0,
  steps: 0,
  elapsed: 0,
  onset: null,
  distance: 0,
  source: null,
  inputDistance: {},
  wallHits: 0,
  touching: false,
  onRoute: [],
  cell: 0,
  wrongTurns: 0,
  offRoute: new Set(),
  pauses: 0,
  path: [],
  nextPathAt: 0,
  reached: false,
  feedbackUntil: 0,
});

// Shows the next maze with the ball at the start. Its clock starts at go().
export function showMaze(g: GameState, c: Context) {
  const spec = c.schedule[g.index];
  g.maze = generateMaze(spec.cols, spec.rows, spec.seed);
  g.ball = cellCenter(g.maze.start);
  g.velocity = { x: 0, y: 0 };
  g.command = STOP;
  g.queue = [];
  g.steps = 0;
  g.elapsed = 0;
  g.onset = null;
  g.distance = 0;
  g.source = null;
  g.inputDistance = {};
  g.wallHits = 0;
  g.touching = false;
  g.onRoute = new Array(g.maze.cols * g.maze.rows).fill(false);
  for (const c of g.maze.solution) g.onRoute[c.row * g.maze.cols + c.col] = true;
  g.cell = g.maze.start.row * g.maze.cols + g.maze.start.col;
  g.wrongTurns = 0;
  g.offRoute = new Set();
  g.pauses = 0;
  g.path = [];
  g.nextPathAt = 0;
  g.reached = false;
  g.phase = "ready";
}

// Starts the maze clock at `t`, or restarts it after a pause.
export function go(g: GameState, t: number) {
  if (g.phase !== "ready") return;
  g.phase = "play";
  g.clock = t;
}

// Stops the ball and the clock until go() is called again.
export function pause(g: GameState) {
  if (g.phase !== "play") return;
  g.phase = "ready";
  g.pauses += 1;
  g.velocity = { x: 0, y: 0 };
  g.command = STOP;
  g.queue = [];
}

export function command(g: GameState, cmd: Command) {
  if (g.phase === "play") g.queue.push(cmd);
}

export function advance(g: GameState, now: number, c: Context): GameEvent[] {
  const events: GameEvent[] = [];
  if (g.phase === "feedback") {
    if (now >= g.feedbackUntil) next(g, c, events);
    return events;
  }
  if (g.phase !== "play" || !g.maze) return events;
  if (now - g.clock > MAX_CATCH_UP_MS) g.clock = now - MAX_CATCH_UP_MS;
  while (g.clock + STEP_MS <= now) {
    const t = g.clock + STEP_MS;
    while (g.queue.length && g.queue[0].t <= t) {
      g.command = g.queue.shift() as Command;
      if (g.command.kind !== "stop" && g.command.source) g.source = g.command.source;
    }
    step(g, c.settings);
    g.clock = t;
    if (g.reached || g.elapsed >= c.settings.max_maze_ms) {
      finish(g, c, t, events);
      break;
    }
  }
  return events;
}

function step(g: GameState, settings: GameSettings) {
  const maze = g.maze as Maze;
  const dt = STEP_MS / 1000;
  const cmd = g.command;
  const target =
    cmd.kind === "velocity" ? { x: cmd.x, y: cmd.y } : cmd.kind === "follow" ? followVelocity(g.ball, cmd) : { x: 0, y: 0 };
  const k = 1 - Math.exp(-STEP_MS / RESPONSE_MS);
  g.velocity = { x: g.velocity.x + (target.x - g.velocity.x) * k, y: g.velocity.y + (target.y - g.velocity.y) * k };

  const before = g.ball;
  const { pos, normals } = moveBall(before, { x: g.velocity.x * dt, y: g.velocity.y * dt }, maze.segments);
  let impact = 0;
  for (const n of normals) {
    const vn = g.velocity.x * n.x + g.velocity.y * n.y;
    if (vn < 0) {
      impact = Math.max(impact, -vn);
      g.velocity = { x: g.velocity.x - vn * n.x, y: g.velocity.y - vn * n.y };
    }
  }
  const contact = normals.length > 0;
  if (contact && !g.touching && impact >= HIT_SPEED) g.wallHits += 1;
  g.touching = contact;
  const moved = Math.hypot(pos.x - before.x, pos.y - before.y);
  g.distance += moved;
  if (g.source) g.inputDistance[g.source] = (g.inputDistance[g.source] ?? 0) + moved;
  g.ball = pos;
  g.steps += 1;
  g.elapsed = (g.steps * 1000) / STEPS_PER_SECOND;

  trackCell(g, pos);

  const start = cellCenter(maze.start);
  if (g.onset === null && Math.hypot(pos.x - start.x, pos.y - start.y) > ONSET_DISTANCE) g.onset = g.elapsed;
  if (settings.record_paths && g.elapsed >= g.nextPathAt) {
    g.path.push([Math.round(g.elapsed), round2(pos.x), round2(pos.y)]);
    g.nextPathAt += PATH_INTERVAL_MS;
  }
  const goal = cellCenter(maze.goal);
  if (Math.hypot(pos.x - goal.x, pos.y - goal.y) < GOAL_DISTANCE) g.reached = true;
}

function trackCell(g: GameState, pos: Vec) {
  const maze = g.maze as Maze;
  const col = Math.floor(pos.x);
  const row = Math.floor(pos.y);
  const inside = (f: number) => f > CELL_MARGIN && f < 1 - CELL_MARGIN;
  if (!inside(pos.x - col) || !inside(pos.y - row)) return;
  const cell = row * maze.cols + col;
  if (cell === g.cell) return;
  if (!g.onRoute[cell]) {
    if (g.onRoute[g.cell]) g.wrongTurns += 1;
    g.offRoute.add(cell);
  }
  g.cell = cell;
}

function finish(g: GameState, c: Context, t: number, events: GameEvent[]) {
  const maze = g.maze as Maze;
  const elapsed = Math.round(g.elapsed);
  events.push({
    kind: "maze",
    result: {
      item: g.index,
      level: g.index + 1,
      type: g.reached,
      value: g.reached ? elapsed : null,
      duration: elapsed,
      cols: maze.cols,
      rows: maze.rows,
      seed: maze.seed,
      route_length: maze.solution.length - 1,
      ...maze.stats,
      distance: round2(g.distance),
      wall_hits: g.wallHits,
      wrong_turns: g.wrongTurns,
      off_route_cells: g.offRoute.size,
      reaction_time: g.onset === null ? null : Math.round(g.onset),
      pauses: g.pauses,
      ...(c.settings.input === "both" ? { input_distance: roundAll(g.inputDistance) } : {}),
      ...(g.reached ? {} : { timed_out: true as const }),
      ...(c.settings.record_paths ? { path: g.path } : {}),
    },
  });
  g.phase = "feedback";
  g.velocity = { x: 0, y: 0 };
  g.feedbackUntil = t + (g.reached ? FEEDBACK_MS : TIMEOUT_FEEDBACK_MS);
}

function next(g: GameState, c: Context, events: GameEvent[]) {
  g.index += 1;
  if (g.index >= c.schedule.length) {
    g.phase = "done";
    events.push({ kind: "done" });
  } else {
    g.phase = "break";
    events.push({ kind: "break", index: g.index });
  }
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const roundAll = (o: Partial<Record<InputMode, number>>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round2(v as number)])) as Partial<Record<InputMode, number>>;
