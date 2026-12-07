import { Feedback, GameSettings, Trial } from "./settings";
import { Point, angleOf, crossing, distance, polar, rotateAround, wrapDegrees } from "./geometry";

export type Input = "mouse" | "tilt";
export type Phase = "break" | "search" | "hold" | "reach" | "feedback" | "done";

export interface TrialResult {
  item: number;
  // Hit
  type: boolean;
  // Block number, starting at 1
  level: number;
  // Signed angular error in degrees, counterclockwise positive
  value: number;
  duration: number;
  target_angle: number;
  rotation: number;
  feedback: Feedback;
  reaction_time: number;
  movement_time: number;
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

export interface GameState {
  phase: Phase;
  trial: number;
  direction: number;
  prevCursor: Point | null;
  searchSince: number;
  holdSince: number;
  goTime: number;
  onsetTime: number;
  landing: Point | null;
  hit: boolean;
  feedbackSince: number;
  feedbackUntil: number;
  tooSlowUntil: number;
  path: number[][];
}

export type GameEvent =
  | { kind: "trial"; result: TrialResult }
  | { kind: "break"; block: number }
  | { kind: "done" };

export const createState = (): GameState => ({
  phase: "break",
  trial: 0,
  direction: 90,
  prevCursor: null,
  searchSince: 0,
  holdSince: 0,
  goTime: 0,
  onsetTime: 0,
  landing: null,
  hit: false,
  feedbackSince: 0,
  feedbackUntil: 0,
  tooSlowUntil: 0,
  path: [],
});

export function startBlock(g: GameState, now: number) {
  g.phase = "search";
  g.searchSince = now;
}

export const cursorFor = (L: Layout, hand: Point, trial: Trial) => rotateAround(L.start, hand, trial.rotation);

// Advances the game by one frame. Returns what happened so the UI can react.
export function step(
  g: GameState,
  now: number,
  hand: Point | null,
  L: Layout,
  schedule: Trial[],
  settings: GameSettings,
  input: Input
): GameEvent[] {
  const events: GameEvent[] = [];
  if (g.phase === "break" || g.phase === "done") return events;
  const trial = schedule[g.trial];
  const handDistance = hand ? distance(L.start, hand) : Infinity;

  if (g.phase === "search") {
    if (handDistance <= L.startRadius) {
      g.phase = "hold";
      g.holdSince = now;
    }
  } else if (g.phase === "hold") {
    if (handDistance > L.startRadius * 1.3) {
      g.phase = "search";
      g.searchSince = now;
    } else if (now - g.holdSince >= settings.hold_time_ms) {
      g.phase = "reach";
      g.goTime = now;
      g.onsetTime = 0;
      g.path = [];
      g.prevCursor = cursorFor(L, hand, trial);
      g.direction = trial.target_angle;
    }
  } else if (g.phase === "reach" && hand) {
    const cursor = cursorFor(L, hand, trial);
    if (!g.onsetTime && handDistance > L.startRadius) g.onsetTime = now;
    if (settings.record_paths) {
      g.path.push([
        Math.round(now - g.goTime),
        Math.round(((hand.x - L.start.x) / L.reach) * 1000) / 1000,
        Math.round(((L.start.y - hand.y) / L.reach) * 1000) / 1000,
      ]);
    }
    if (distance(L.start, cursor) >= L.reach) {
      const landing = crossing(L.start, g.prevCursor ?? L.start, cursor, L.reach);
      const onset = g.onsetTime || now;
      const movementTime = now - onset;
      g.landing = landing;
      g.hit = distance(landing, polar(L.start, trial.target_angle, L.reach)) <= L.boardRadius;
      if (g.prevCursor && distance(g.prevCursor, landing) > 0.5) g.direction = angleOf(g.prevCursor, landing);
      g.phase = "feedback";
      g.feedbackSince = now;
      g.feedbackUntil = now + FEEDBACK_MS;
      if (movementTime > settings.max_movement_time_ms[input]) g.tooSlowUntil = now + TOO_SLOW_MS;
      events.push({
        kind: "trial",
        result: {
          item: g.trial,
          type: g.hit,
          level: trial.block + 1,
          value: Math.round(wrapDegrees(angleOf(L.start, landing) - trial.target_angle) * 10) / 10,
          duration: Math.round(now - g.goTime),
          target_angle: trial.target_angle,
          rotation: trial.rotation,
          feedback: trial.feedback,
          reaction_time: Math.round(onset - g.goTime),
          movement_time: Math.round(movementTime),
          ...(settings.record_paths ? { path: g.path } : {}),
        },
      });
    } else {
      if (g.prevCursor && distance(g.prevCursor, cursor) > 1) g.direction = angleOf(g.prevCursor, cursor);
      g.prevCursor = cursor;
    }
  } else if (g.phase === "feedback" && now >= g.feedbackUntil) {
    const previousBlock = trial.block;
    g.trial += 1;
    g.landing = null;
    g.prevCursor = null;
    if (g.trial >= schedule.length) {
      g.phase = "done";
      events.push({ kind: "done" });
    } else if (schedule[g.trial].block !== previousBlock) {
      g.phase = "break";
      events.push({ kind: "break", block: schedule[g.trial].block });
    } else {
      g.phase = "search";
      g.searchSince = now;
    }
  }
  return events;
}
