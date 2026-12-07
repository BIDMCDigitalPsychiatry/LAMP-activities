import { Feedback, GameSettings, Trial } from "./settings";
import { Point, angleOf, crossingFraction, distance, polar, rotateAround, wrapDegrees } from "./geometry";

// The game runs on input samples that carry their own timestamps (pointer or
// sensor events), so reaction and movement times don't depend on the screen's
// refresh rate. tick() handles what depends on the clock alone.

export type InputMode = "tilt" | "mouse" | "touch" | "pen";
export type Phase = "break" | "search" | "hold" | "reach" | "feedback" | "done";
export type AbortReason = "input_lost" | "jump" | "hidden" | "resize" | "rotated" | "sensor";

export interface InputSample {
  t: number;
  x: number;
  y: number;
}

export interface TrialResult {
  item: number;
  // Hit
  type: boolean;
  // Block number, starting at 1
  level: number;
  // Signed angular error in degrees, counterclockwise positive; null if timed out
  value: number | null;
  duration: number;
  target_angle: number;
  rotation: number;
  feedback: Feedback;
  reaction_time: number | null;
  movement_time: number | null;
  timed_out?: true;
  path?: number[][];
}

export interface Layout {
  start: Point;
  reach: number;
  startRadius: number;
  boardRadius: number;
  dartLength: number;
}

export function layout(width: number, height: number): Layout {
  const unit = Math.min(width, height);
  return {
    start: { x: width / 2, y: height / 2 },
    reach: unit * 0.32,
    startRadius: Math.max(14, unit * 0.035),
    boardRadius: Math.max(18, unit * 0.065),
    dartLength: Math.max(28, unit * 0.08),
  };
}

export const FEEDBACK_MS = 900;
export const TOO_SLOW_MS = 1200;
// The hand may drift this far (in start radii) during the hold.
const HOLD_TOLERANCE = 1.3;
// A single sample moving further than this fraction of the reach is a jump,
// such as lifting a finger and tapping elsewhere, not a throw.
const MAX_JUMP = 0.5;

export interface GameState {
  phase: Phase;
  trial: number;
  hand: Point | null;
  holdSince: number;
  goTime: number;
  goHand: Point | null;
  onsetTime: number;
  last: { t: number; hand: Point; cursor: Point } | null;
  direction: number;
  landing: Point | null;
  hit: boolean;
  timedOut: boolean;
  feedbackSince: number;
  feedbackUntil: number;
  tooSlowUntil: number;
  path: number[][];
  aborted: Partial<Record<AbortReason, number>>;
}

export type GameEvent =
  | { kind: "trial"; result: TrialResult }
  | { kind: "break"; block: number }
  | { kind: "done" }
  | { kind: "aborted"; reason: AbortReason };

export interface Context {
  L: Layout;
  schedule: Trial[];
  settings: GameSettings;
  input: InputMode;
}

export const createState = (): GameState => ({
  phase: "break",
  trial: 0,
  hand: null,
  holdSince: 0,
  goTime: 0,
  goHand: null,
  onsetTime: 0,
  last: null,
  direction: 90,
  landing: null,
  hit: false,
  timedOut: false,
  feedbackSince: 0,
  feedbackUntil: 0,
  tooSlowUntil: 0,
  path: [],
  aborted: {},
});

export function startBlock(g: GameState) {
  g.phase = "search";
  g.hand = null;
}

// Drops the current throw; the same trial runs again.
export function abortTrial(g: GameState, reason: AbortReason): GameEvent[] {
  if (g.phase !== "hold" && g.phase !== "reach") return [];
  const wasReach = g.phase === "reach";
  g.phase = "search";
  g.last = null;
  if (!wasReach) return [];
  g.aborted[reason] = (g.aborted[reason] || 0) + 1;
  return [{ kind: "aborted", reason }];
}

const cursorFor = (ctx: Context, hand: Point, trial: Trial) => rotateAround(ctx.L.start, hand, trial.rotation);

// Where to draw the dart during a throw. It stays at the start until the
// throw begins, so a rotated trial can't be told apart before moving.
export function dartPosition(g: GameState, ctx: Context): Point | null {
  if (g.phase === "hold") return ctx.L.start;
  if (g.phase !== "reach" || !g.hand) return null;
  return g.onsetTime ? cursorFor(ctx, g.hand, ctx.schedule[g.trial]) : ctx.L.start;
}

const maxMovementTime = (ctx: Context) =>
  ctx.input === "tilt" ? ctx.settings.max_movement_time_ms.tilt : ctx.settings.max_movement_time_ms.mouse;

function enterFeedback(g: GameState, t: number) {
  g.phase = "feedback";
  g.feedbackSince = t;
  g.feedbackUntil = t + FEEDBACK_MS;
}

export function input(g: GameState, s: InputSample | null, ctx: Context): GameEvent[] {
  const { L } = ctx;
  if (!s) {
    g.hand = null;
    if (g.phase === "hold") g.phase = "search";
    return g.phase === "reach" ? abortTrial(g, "input_lost") : [];
  }
  const hand = { x: s.x, y: s.y };
  g.hand = hand;
  const handDistance = distance(L.start, hand);

  if (g.phase === "search") {
    if (handDistance <= L.startRadius) {
      g.phase = "hold";
      g.holdSince = s.t;
    }
    return [];
  }
  if (g.phase === "hold") {
    if (handDistance > L.startRadius * HOLD_TOLERANCE) g.phase = "search";
    return [];
  }
  if (g.phase !== "reach" || s.t < g.goTime || !g.last) return [];

  const trial = ctx.schedule[g.trial];
  if (distance(g.last.hand, hand) > L.reach * MAX_JUMP) return abortTrial(g, "jump");
  // Movement starts when the hand leaves the spot it held at go.
  if (!g.onsetTime && distance(g.goHand, hand) > L.startRadius) g.onsetTime = s.t;
  if (ctx.settings.record_paths) {
    g.path.push([
      Math.round(s.t - g.goTime),
      Math.round(((hand.x - L.start.x) / L.reach) * 1000) / 1000,
      Math.round(((L.start.y - hand.y) / L.reach) * 1000) / 1000,
    ]);
  }
  const cursor = cursorFor(ctx, hand, trial);
  if (distance(L.start, cursor) < L.reach) {
    if (distance(g.last.cursor, cursor) > 1) g.direction = angleOf(g.last.cursor, cursor);
    g.last = { t: s.t, hand, cursor };
    return [];
  }

  // Interpolate where and when the dart reached the board's distance.
  const k = crossingFraction(L.start, g.last.cursor, cursor, L.reach);
  const landing = {
    x: g.last.cursor.x + (cursor.x - g.last.cursor.x) * k,
    y: g.last.cursor.y + (cursor.y - g.last.cursor.y) * k,
  };
  const landingTime = g.last.t + (s.t - g.last.t) * k;
  const onset = g.onsetTime || landingTime;
  const movementTime = landingTime - onset;
  if (distance(g.last.cursor, landing) > 0.5) g.direction = angleOf(g.last.cursor, landing);
  g.landing = landing;
  g.timedOut = false;
  g.hit = distance(landing, polar(L.start, trial.target_angle, L.reach)) <= L.boardRadius;
  enterFeedback(g, s.t);
  if (movementTime > maxMovementTime(ctx)) g.tooSlowUntil = s.t + TOO_SLOW_MS;
  return [
    {
      kind: "trial",
      result: {
        item: g.trial,
        type: g.hit,
        level: trial.block + 1,
        value: Math.round(wrapDegrees(angleOf(L.start, landing) - trial.target_angle) * 10) / 10,
        duration: Math.round(landingTime - g.goTime),
        target_angle: trial.target_angle,
        rotation: trial.rotation,
        feedback: trial.feedback,
        reaction_time: Math.round(onset - g.goTime),
        movement_time: Math.round(movementTime),
        ...(ctx.settings.record_paths ? { path: g.path } : {}),
      },
    },
  ];
}

export function tick(g: GameState, now: number, ctx: Context): GameEvent[] {
  const trial = ctx.schedule[g.trial];
  if (g.phase === "hold" && g.hand && now - g.holdSince >= ctx.settings.hold_time_ms) {
    g.phase = "reach";
    g.goTime = now;
    g.goHand = g.hand;
    g.onsetTime = 0;
    g.path = [];
    g.last = { t: now, hand: g.hand, cursor: cursorFor(ctx, g.hand, trial) };
    g.direction = trial.target_angle;
    return [];
  }
  if (g.phase === "reach" && now - g.goTime >= ctx.settings.max_trial_ms) {
    g.landing = null;
    g.hit = false;
    g.timedOut = true;
    g.tooSlowUntil = now + TOO_SLOW_MS;
    enterFeedback(g, now);
    return [
      {
        kind: "trial",
        result: {
          item: g.trial,
          type: false,
          level: trial.block + 1,
          value: null,
          duration: Math.round(now - g.goTime),
          target_angle: trial.target_angle,
          rotation: trial.rotation,
          feedback: trial.feedback,
          reaction_time: g.onsetTime ? Math.round(g.onsetTime - g.goTime) : null,
          movement_time: null,
          timed_out: true,
          ...(ctx.settings.record_paths ? { path: g.path } : {}),
        },
      },
    ];
  }
  if (g.phase === "feedback" && now >= g.feedbackUntil) {
    const previousBlock = trial.block;
    g.trial += 1;
    g.landing = null;
    g.last = null;
    if (g.trial >= ctx.schedule.length) {
      g.phase = "done";
      return [{ kind: "done" }];
    }
    if (ctx.schedule[g.trial].block !== previousBlock) {
      g.phase = "break";
      return [{ kind: "break", block: ctx.schedule[g.trial].block }];
    }
    g.phase = "search";
  }
  return [];
}
