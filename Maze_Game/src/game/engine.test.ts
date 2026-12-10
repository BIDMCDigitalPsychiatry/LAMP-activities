import { describe, expect, test } from "@jest/globals";
import {
  Command,
  Context,
  FEEDBACK_MS,
  GameEvent,
  GameState,
  MazeResult,
  STEP_MS,
  TIMEOUT_FEEDBACK_MS,
  advance,
  command,
  createState,
  go,
  pause,
  showMaze,
} from "./engine";
import { E, N, S, W, cellCenter } from "./maze";
import { MAX_SPEED } from "./control";
import { buildSchedule, normalizeSettings } from "./settings";
import { seededRandom } from "./random";

const context = (raw: object): Context => {
  const settings = normalizeSettings({ maze_set: "A", ...raw });
  return { settings, schedule: buildSchedule(settings, 1001) };
};

const cellOf = (g: GameState) => ({ col: Math.floor(g.ball.x), row: Math.floor(g.ball.y) });

// Steers toward the next cell on the route, like a participant who knows the way.
function steer(g: GameState, t: number): Command {
  const maze = g.maze;
  const here = cellOf(g);
  const i = maze.solution.findIndex((c) => c.col === here.col && c.row === here.row);
  const target = cellCenter(maze.solution[Math.min(i + 1, maze.solution.length - 1)]);
  const dx = target.x - g.ball.x;
  const dy = target.y - g.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  return { t, kind: "velocity", x: (dx / d) * MAX_SPEED * 0.8, y: (dy / d) * MAX_SPEED * 0.8 };
}

function run(g: GameState, c: Context, from: number, until: (events: GameEvent[], t: number) => boolean, control?: (t: number) => Command | null) {
  const events: GameEvent[] = [];
  let t = from;
  for (let frames = 0; frames < 100000; frames++) {
    t += 16;
    const cmd = control?.(t);
    if (cmd) command(g, cmd);
    events.push(...advance(g, t, c));
    if (until(events, t)) break;
  }
  return { events, t };
}

const mazeResult = (events: GameEvent[]) => (events.find((e) => e.kind === "maze") as { result: MazeResult } | undefined)?.result;

describe("a maze", () => {
  test("following the route reaches the goal and reports the maze", () => {
    const c = context({ mazes: 2, difficulty: "medium" });
    const g = createState();
    showMaze(g, c);
    expect(g.ball).toEqual(cellCenter(g.maze.start));
    go(g, 1000);
    const { events, t } = run(g, c, 1000, (e) => !!mazeResult(e), (now) => steer(g, now));
    const result = mazeResult(events);
    expect(result).toMatchObject({ item: 0, level: 1, type: true, cols: 7, rows: 10, seed: c.schedule[0].seed, pauses: 0 });
    expect(result.timed_out).toBeUndefined();
    expect(result.value).toBe(result.duration);
    expect(result.value).toBeGreaterThan(0);
    expect(result.value).toBeLessThanOrEqual(t - 1000);
    expect(result.route_length).toBe(g.maze.solution.length - 1);
    // Cutting corners makes the rolled distance a little shorter than center to center.
    expect(result.distance).toBeGreaterThan(result.route_length * 0.7);
    expect(result.distance).toBeLessThan(result.route_length * 1.3);
    expect(result.reaction_time).toBeGreaterThan(0);
    expect(result.reaction_time).toBeLessThan(200);
    expect(result.path).toBeUndefined();
    expect(result).toMatchObject({ ...g.maze.stats, wrong_turns: 0, off_route_cells: 0 });

    // Feedback, then the card for the next maze.
    expect(g.phase).toBe("feedback");
    expect(advance(g, t + FEEDBACK_MS - 20, c)).toEqual([]);
    expect(advance(g, t + FEEDBACK_MS, c)).toEqual([{ kind: "break", index: 1 }]);
    expect(g.phase).toBe("break");
  });

  test("the ball never passes through a wall", () => {
    const c = context({ mazes: 1, difficulty: "hard", max_maze_ms: 600000 });
    const g = createState();
    showMaze(g, c);
    go(g, 0);
    const random = seededRandom(3);
    const { cols, rows, walls } = g.maze;
    let before = cellOf(g);
    let t = 0;
    let moves = 0;
    const illegal: string[] = [];
    for (let i = 0; i < 6000 && g.phase === "play"; i++) {
      t += 5;
      if (i % 20 === 0) {
        const angle = random() * 2 * Math.PI;
        command(g, { t, kind: "velocity", x: Math.cos(angle) * MAX_SPEED, y: Math.sin(angle) * MAX_SPEED });
      }
      advance(g, t, c);
      const after = cellOf(g);
      const dc = after.col - before.col;
      const dr = after.row - before.row;
      const bit = dc === 1 ? E : dc === -1 ? W : dr === 1 ? S : N;
      const outside = after.col < 0 || after.col >= cols || after.row < 0 || after.row >= rows;
      const through = (dc || dr) && (Math.abs(dc) + Math.abs(dr) !== 1 || walls[before.row * cols + before.col] & bit);
      if (outside || through) illegal.push(`${before.col},${before.row} -> ${after.col},${after.row} at ${t} ms`);
      if (dc || dr) moves++;
      before = after;
    }
    expect(illegal).toEqual([]);
    expect(moves).toBeGreaterThan(20);
  });

  test("a pause stops the clock until go() is called again", () => {
    const c = context({ mazes: 1, difficulty: "easy" });
    const g = createState();
    showMaze(g, c);
    go(g, 1000);
    const { t } = run(g, c, 1000, (_, now) => now >= 1500, (now) => steer(g, now));
    const elapsedBefore = g.elapsed;
    expect(elapsedBefore).toBeGreaterThan(400);
    pause(g);
    expect(g.phase).toBe("ready");
    expect(g.velocity).toEqual({ x: 0, y: 0 });
    expect(advance(g, t + 60000, c)).toEqual([]);
    expect(g.elapsed).toBe(elapsedBefore);
    go(g, t + 60000);
    const { events, t: end } = run(g, c, t + 60000, (e) => !!mazeResult(e), (now) => steer(g, now));
    const result = mazeResult(events);
    expect(result.type).toBe(true);
    expect(result.pauses).toBe(1);
    expect(result.value).toBeLessThan(end - 1000 - 60000 + 500);
  });

  test("a maze not finished in time is skipped", () => {
    const c = context({ mazes: 2, max_maze_ms: 10000 });
    const g = createState();
    showMaze(g, c);
    go(g, 0);
    const { events, t } = run(g, c, 0, (e) => !!mazeResult(e));
    expect(mazeResult(events)).toMatchObject({ type: false, value: null, duration: 10000, timed_out: true, reaction_time: null });
    expect(advance(g, t + TIMEOUT_FEEDBACK_MS, c)).toEqual([{ kind: "break", index: 1 }]);

    showMaze(g, c);
    go(g, t + 5000);
    const last = run(g, c, t + 5000, (e) => e.some((x) => x.kind === "done"));
    expect(last.events.map((e) => e.kind)).toEqual(["maze", "done"]);
    expect(g.phase).toBe("done");
  });

  test("commands take effect at their own timestamps, whatever the frame rate", () => {
    const c = context({ mazes: 1, difficulty: "hard" });
    const positions = [16, 40].map((frame) => {
      const g = createState();
      showMaze(g, c);
      go(g, 0);
      command(g, { t: 37, kind: "velocity", x: 0, y: -MAX_SPEED });
      command(g, { t: 301, kind: "velocity", x: MAX_SPEED, y: 0 });
      command(g, { t: 555, kind: "stop" });
      for (let t = frame; t <= 1000; t += frame) advance(g, t, c);
      advance(g, 1000, c);
      return { ...g.ball, elapsed: g.elapsed };
    });
    expect(positions[0]).toEqual(positions[1]);
  });

  test("hitting a wall counts once; sliding along it doesn't", () => {
    const c = context({ mazes: 1, difficulty: "hard" });
    const g = createState();
    showMaze(g, c);
    go(g, 0);
    // The start is in the bottom-left corner, against the outer wall below it.
    command(g, { t: 0, kind: "velocity", x: 0, y: MAX_SPEED });
    advance(g, 500, c);
    expect(g.wallHits).toBe(1);
    command(g, { t: 500, kind: "velocity", x: 0, y: MAX_SPEED });
    advance(g, 1500, c);
    expect(g.wallHits).toBe(1);
  });

  test("records the path every 50 ms when asked", () => {
    const c = context({ mazes: 1, record_paths: true });
    const g = createState();
    showMaze(g, c);
    go(g, 0);
    const { events } = run(g, c, 0, (e) => !!mazeResult(e), (now) => steer(g, now));
    const { path, duration } = mazeResult(events);
    expect(path.length).toBeGreaterThan(duration / 50 - 2);
    expect(path.length).toBeLessThan(duration / 50 + 2);
    expect(path[1][0] - path[0][0]).toBeCloseTo(50, -1);
    expect(path[0].length).toBe(3);
  });
});

test("steps are small next to the ball", () => {
  expect((MAX_SPEED * STEP_MS) / 1000).toBeLessThan(0.02);
});

test("a detour into a side branch counts as one wrong turn", () => {
  const c = context({ mazes: 1, difficulty: "hard" });
  const g = createState();
  showMaze(g, c);
  const maze = g.maze;
  const route = maze.solution.map((cell) => cell.row * maze.cols + cell.col);
  const open = (i: number) =>
    [
      { bit: N, d: -maze.cols },
      { bit: E, d: 1 },
      { bit: S, d: maze.cols },
      { bit: W, d: -1 },
    ]
      .filter((o) => !(maze.walls[i] & o.bit))
      .map((o) => i + o.d);
  const k = route.findIndex((i, n) => n < route.length - 1 && open(i).some((x) => !route.includes(x)));
  const side = open(route[k]).find((x) => !route.includes(x));
  const centers = [...route.slice(0, k + 1), side, ...route.slice(k)].map((i) => ({ x: (i % maze.cols) + 0.5, y: Math.floor(i / maze.cols) + 0.5 }));
  let next = 1;
  go(g, 1000);
  const { events } = run(
    g,
    c,
    1000,
    (e) => !!mazeResult(e),
    (t) => {
      const target = centers[Math.min(next, centers.length - 1)];
      const dx = target.x - g.ball.x;
      const dy = target.y - g.ball.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.1) next += 1;
      return { t, kind: "velocity", x: (dx / (d || 1)) * MAX_SPEED * 0.6, y: (dy / (d || 1)) * MAX_SPEED * 0.6 };
    }
  );
  expect(mazeResult(events)).toMatchObject({ type: true, wrong_turns: 1, off_route_cells: 1 });
});

test("with both inputs, distance is split by the input that moved the ball", () => {
  const c = context({ mazes: 1, input: "both" });
  const g = createState();
  showMaze(g, c);
  go(g, 1000);
  const { events } = run(
    g,
    c,
    1000,
    (e) => !!mazeResult(e),
    (t) => ({ ...steer(g, t), source: t < 2500 ? "tilt" : "touch" } as Command)
  );
  const result = mazeResult(events);
  expect(result.input_distance.tilt).toBeGreaterThan(0);
  expect(result.input_distance.touch).toBeGreaterThan(0);
  expect(result.input_distance.tilt + result.input_distance.touch).toBeCloseTo(result.distance, 1);
});

test("other sessions don't report distance by input", () => {
  const c = context({ mazes: 1 });
  const g = createState();
  showMaze(g, c);
  go(g, 1000);
  const { events } = run(g, c, 1000, (e) => !!mazeResult(e), (t) => ({ ...steer(g, t), source: "tilt" } as Command));
  expect(mazeResult(events).input_distance).toBeUndefined();
});
