import { mazeSeeds } from "./random";

export type Difficulty = "progressive" | "easy" | "medium" | "hard";
export type MazeSet = "random" | "A" | "B" | "C" | "D";
export type InputSetting = "tilt" | "drag" | "both";

export interface GameSettings {
  mazes: number;
  // "progressive" grows the mazes from the smallest size to the largest.
  difficulty: Difficulty;
  // "random" gives new mazes every session. A to D are fixed sets, the same
  // for every participant, for alternate forms.
  maze_set: MazeSet;
  // Phones only. "tilt" and "both" fall back to dragging without a motion sensor.
  input: InputSetting;
  tilt_sensitivity: number;
  // A maze not finished in this time, excluding pauses, is skipped.
  max_maze_ms: number;
  record_paths: boolean;
}

export interface MazeSpec {
  cols: number;
  rows: number;
  seed: number;
}

// Columns x rows, smallest to largest. Portrait, to fill a phone screen.
export const SIZES: [number, number][] = [
  [4, 6],
  [5, 7],
  [6, 8],
  [7, 10],
  [8, 11],
  [9, 13],
];
const DIFFICULTY_SIZE = { easy: 1, medium: 3, hard: 5 };
export const SET_SEEDS: Record<Exclude<MazeSet, "random">, number> = { A: 1001, B: 2002, C: 3003, D: 4004 };
export const LIMITS = { mazes: 20 };

// Blank values, as settings forms send for a cleared field, use the default.
const num = (v: any, fallback: number, min: number, max: number) => {
  if (v === null || v === undefined || v === "" || typeof v === "boolean") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const oneOf = <T,>(v: any, options: readonly T[], fallback: T): T => (options.includes(v) ? v : fallback);

// Placeholder defaults until researchers confirm them.
export function normalizeSettings(raw: any): GameSettings {
  const s = raw && typeof raw === "object" ? raw : {};
  // The first version only read `level`, as the number of levels.
  const count = s.mazes ?? s.level;
  return {
    mazes: Math.round(num(count, 6, 1, LIMITS.mazes)),
    difficulty: oneOf(s.difficulty, ["progressive", "easy", "medium", "hard"] as const, "progressive"),
    maze_set: oneOf(s.maze_set, ["random", "A", "B", "C", "D"] as const, "random"),
    input: oneOf(s.input, ["tilt", "drag", "both"] as const, "tilt"),
    tilt_sensitivity: num(s.tilt_sensitivity, 1, 0.25, 4),
    max_maze_ms: num(s.max_maze_ms, 120000, 10000, 600000),
    record_paths: s.record_paths === true,
  };
}

export function mazeSize(settings: GameSettings, index: number): [number, number] {
  if (settings.difficulty !== "progressive") return SIZES[DIFFICULTY_SIZE[settings.difficulty]];
  if (settings.mazes === 1) return SIZES[0];
  return SIZES[Math.round((index * (SIZES.length - 1)) / (settings.mazes - 1))];
}

export function buildSchedule(settings: GameSettings, sessionSeed: number): MazeSpec[] {
  return mazeSeeds(sessionSeed, settings.mazes).map((seed, i) => {
    const [cols, rows] = mazeSize(settings, i);
    return { cols, rows, seed };
  });
}
