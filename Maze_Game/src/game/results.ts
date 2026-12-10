import { GameSettings, MazeSpec } from "./settings";
import { InputMode, MazeResult, PauseReason } from "./engine";
import { SampleStats } from "../sensors/motionSource";

export interface Calibration {
  t: number;
  x: number;
  y: number;
  reason: "maze" | "recenter" | "resume";
}

// What the game learns about the session as it runs.
export interface SessionInfo {
  pointerType: InputMode | null;
  calibrations: Calibration[];
  pauses: Partial<Record<PauseReason, number>>;
}

export const newSession = (): SessionInfo => ({ pointerType: null, calibrations: [], pauses: {} });

// The session's input: one mode, or "both" for tilt and dragging together.
export type SessionInput = InputMode | "both";

export interface DeviceInfo {
  type: "phone" | "tablet" | "computer";
  os: string | null;
  os_version: string | null;
  // The screen in CSS pixels, as the browser reports it.
  screen_width: number;
  screen_height: number;
}

const mean = (values: number[], digits: number) => {
  if (!values.length) return null;
  const scale = 10 ** digits;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * scale) / scale;
};
const round1 = (v: number) => Math.round(v * 10) / 10;

function totalByInput(list: MazeResult[]) {
  const total: Partial<Record<InputMode, number>> = {};
  for (const r of list) {
    for (const [k, v] of Object.entries(r.input_distance ?? {})) {
      total[k as InputMode] = Math.round(((total[k as InputMode] ?? 0) + (v as number)) * 100) / 100;
    }
  }
  return total;
}

export function buildResults(a: {
  results: MazeResult[];
  settings: GameSettings;
  schedule: MazeSpec[];
  seed: number;
  input: SessionInput;
  device: DeviceInfo;
  session: SessionInfo;
  sensorStats: SampleStats | null;
  timestamp: number;
  duration: number;
  exited: boolean;
  fields: object;
}) {
  const list = a.results;
  const completed = list.filter((r) => r.type);
  return {
    timestamp: a.timestamp,
    duration: a.duration,
    static_data: {
      task_version: 2,
      input: a.input,
      device: a.device,
      settings: a.settings,
      seed: a.seed,
      total_mazes: a.schedule.length,
      mazes_played: list.length,
      mazes_completed: completed.length,
      timed_out: list.length - completed.length,
      mean_time_ms: mean(
        completed.map((r) => r.value as number),
        0
      ),
      mean_wall_hits: mean(
        list.map((r) => r.wall_hits),
        1
      ),
      mean_wrong_turns: mean(
        list.map((r) => r.wrong_turns),
        1
      ),
      pauses: a.session.pauses,
      ...(a.settings.input === "both" ? { input_distance: totalByInput(list) } : {}),
      ...(a.input === "tilt" || a.input === "both"
        ? {
            sensor: {
              calibrations: a.session.calibrations.map((c) => ({
                t: Math.round(c.t),
                x: round1(c.x),
                y: round1(c.y),
                reason: c.reason,
              })),
              samples: a.sensorStats?.count ?? 0,
              median_interval_ms: a.sensorStats?.medianIntervalMs ?? null,
              max_gap_ms: a.sensorStats?.maxGapMs ?? null,
            },
          }
        : {}),
      // Fields every LAMP activity reports.
      correct_answers: completed.length,
      wrong_answers: list.length - completed.length,
      total_questions: list.length,
      score: list.length ? Math.round((completed.length / list.length) * 100) : 0,
      point: completed.length,
    },
    temporal_slices: [...list, ...(a.exited ? [{ type: "manual_exit", value: true }] : [])],
    ...a.fields,
  };
}
