import { GameSettings, Trial } from "./settings";
import { AbortReason, InputMode, TrialResult } from "./engine";
import { SampleStats } from "../sensors/motionSource";

export interface Calibration {
  t: number;
  x: number;
  y: number;
  reason: "block" | "recenter" | "resume";
}

// What the game learns about the session as it runs.
export interface SessionInfo {
  pointerType: InputMode | null;
  calibrations: Calibration[];
  aborted: Partial<Record<AbortReason, number>>;
}

export const newSession = (): SessionInfo => ({ pointerType: null, calibrations: [], aborted: {} });

const average = (values: number[]) =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;
const round1 = (v: number) => Math.round(v * 10) / 10;

export function buildResults(a: {
  results: TrialResult[];
  settings: GameSettings;
  schedule: Trial[];
  input: InputMode;
  session: SessionInfo;
  sensorStats: SampleStats | null;
  timestamp: number;
  duration: number;
  exited: boolean;
  fields: object;
}) {
  const list = a.results;
  const hits = list.filter((r) => r.type).length;
  const hitRate = list.length ? Math.round((hits / list.length) * 100) : 0;
  const errors = (rs: TrialResult[]) => rs.filter((r) => r.value !== null).map((r) => r.value);
  return {
    timestamp: a.timestamp,
    duration: a.duration,
    static_data: {
      task_version: 2,
      input: a.input,
      settings: a.settings,
      ...(a.settings.level ? { level: a.settings.level } : {}),
      total_trials: a.schedule.length,
      trials_completed: list.length,
      hits,
      hit_rate: hitRate,
      timed_out: list.filter((r) => r.timed_out).length,
      mean_abs_error: average(errors(list).map(Math.abs)),
      blocks: a.settings.blocks.map((b, i) => {
        const rs = list.filter((r) => r.level === i + 1);
        return {
          name: b.name,
          trials_completed: rs.length,
          hits: rs.filter((r) => r.type).length,
          mean_error: average(errors(rs)),
          mean_abs_error: average(errors(rs).map(Math.abs)),
        };
      }),
      aborted_trials: a.session.aborted,
      ...(a.input === "tilt"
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
      correct_answers: hits,
      wrong_answers: list.length - hits,
      total_questions: list.length,
      score: hitRate,
      point: hits,
    },
    temporal_slices: [...list, ...(a.exited ? [{ type: "manual_exit", value: true }] : [])],
    ...a.fields,
  };
}
