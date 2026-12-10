import { MIN_DURATION_S } from "./timing";

// Positions from Apple ResearchKit's tremor task, in its order.
export const POSITIONS = ["in_lap", "at_shoulder", "elbow_bent", "touch_nose", "queen_wave"] as const;
export type Position = typeof POSITIONS[number];
export type Hand = "left" | "right";
export type HandsSetting = "both" | "left" | "right";
export type HandOrder = "random" | "left_first" | "right_first";

export interface GameSettings {
  positions: Position[];
  hands: HandsSetting;
  // With both hands: which goes first. "random" picks per session.
  hand_order: HandOrder;
  duration_s: number;
  // Save every motion reading, not just the summary.
  record_raw: boolean;
}

export const DEFAULT_POSITIONS: Position[] = ["in_lap", "at_shoulder", "touch_nose"];
export const MAX_DURATION_S = 30;

const oneOf = <T,>(v: any, options: readonly T[], fallback: T): T => (options.includes(v) ? v : fallback);

// Placeholder defaults until researchers confirm them.
export function normalizeSettings(raw: any): GameSettings {
  const s = raw && typeof raw === "object" ? raw : {};
  const chosen = Array.isArray(s.positions) ? POSITIONS.filter((p) => s.positions.includes(p)) : [];
  const duration = typeof s.duration_s === "boolean" || s.duration_s === "" || s.duration_s == null ? NaN : Number(s.duration_s);
  return {
    positions: chosen.length ? chosen : DEFAULT_POSITIONS,
    hands: oneOf(s.hands, ["both", "left", "right"] as const, "both"),
    hand_order: oneOf(s.hand_order, ["random", "left_first", "right_first"] as const, "random"),
    duration_s: Number.isFinite(duration) ? Math.round(Math.min(MAX_DURATION_S, Math.max(MIN_DURATION_S, duration))) : 10,
    record_raw: s.record_raw !== false,
  };
}

export function handSequence(settings: GameSettings, random: () => number): Hand[] {
  if (settings.hands !== "both") return [settings.hands];
  const leftFirst = settings.hand_order === "random" ? random() < 0.5 : settings.hand_order === "left_first";
  return leftFirst ? ["left", "right"] : ["right", "left"];
}

export interface PlannedRecording {
  hand: Hand;
  position: Position;
}

export const buildPlan = (settings: GameSettings, hands: Hand[]): PlannedRecording[] =>
  hands.flatMap((hand) => settings.positions.map((position) => ({ hand, position })));
