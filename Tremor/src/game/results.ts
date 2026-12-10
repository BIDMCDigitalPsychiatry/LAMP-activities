import { GameSettings, Hand, PlannedRecording, Position } from "./settings";
import { Recording } from "./recording";
import { Series, TremorMeasures, tremorMeasures } from "./analysis";
import { SampleStats } from "../sensors/motionSource";

export type InterruptReason = "hidden" | "sensor";

export interface DeviceInfo {
  type: "phone" | "tablet" | "computer";
  os: string | null;
  os_version: string | null;
  // The screen in CSS pixels, as the browser reports it.
  screen_width: number;
  screen_height: number;
}

export interface RecordingResult {
  // Recording index, starting at 0
  item: number;
  // Recording number, starting at 1
  level: number;
  // Recorded; false when the participant skipped the hand
  type: boolean;
  // Tremor strength: accel_rms, in g
  value: number | null;
  // Length of the recording in ms
  duration: number;
  hand: Hand;
  position: Position;
  // Times the recording was interrupted and restarted
  retries: number;
  skipped?: "hand";
  samples?: number;
  median_interval_ms?: number | null;
  max_gap_ms?: number;
  low_quality?: true;
  accel_source?: Recording["accel_source"];
  gravity?: [number, number, number];
  accel_rms?: number | null;
  accel_peak_hz?: number | null;
  accel_share_3_7?: number | null;
  accel_peak_share?: number | null;
  gyro_rms?: number | null;
  gyro_peak_hz?: number | null;
  gyro_share_3_7?: number | null;
  gyro_peak_share?: number | null;
  // Only with record_raw
  accel?: Series;
  gyro?: Series | null;
}

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

function measureFields(prefix: "accel" | "gyro", m: TremorMeasures | null, rmsDigits: number) {
  return {
    [`${prefix}_rms`]: m ? round(m.rms, rmsDigits) : null,
    [`${prefix}_peak_hz`]: m ? round(m.peak_hz, 2) : null,
    [`${prefix}_share_3_7`]: m ? round(m.share_3_7, 3) : null,
    [`${prefix}_peak_share`]: m ? round(m.peak_share, 3) : null,
  };
}

export function recordingResult(
  index: number,
  planned: PlannedRecording,
  recording: Recording,
  durationMs: number,
  retries: number,
  recordRaw: boolean
): RecordingResult {
  const accel = tremorMeasures(recording.accel);
  const gyro = recording.gyro ? tremorMeasures(recording.gyro) : null;
  return {
    item: index,
    level: index + 1,
    type: true,
    value: accel ? round(accel.rms, 5) : null,
    duration: Math.round(durationMs),
    hand: planned.hand,
    position: planned.position,
    retries,
    samples: recording.samples,
    median_interval_ms: recording.median_interval_ms,
    max_gap_ms: recording.max_gap_ms,
    ...(recording.low_quality ? { low_quality: true as const } : {}),
    accel_source: recording.accel_source,
    gravity: recording.gravity,
    ...measureFields("accel", accel, 5),
    ...measureFields("gyro", gyro, 4),
    ...(recordRaw ? { accel: recording.accel, gyro: recording.gyro } : {}),
  };
}

export const skippedResult = (index: number, planned: PlannedRecording): RecordingResult => ({
  item: index,
  level: index + 1,
  type: false,
  value: null,
  duration: 0,
  hand: planned.hand,
  position: planned.position,
  retries: 0,
  skipped: "hand",
});

export function buildResults(a: {
  results: RecordingResult[];
  settings: GameSettings;
  hands: Hand[];
  planned: number;
  device: DeviceInfo;
  interruptions: Partial<Record<InterruptReason, number>>;
  sensorStats: SampleStats;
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
      task_version: 1,
      input: "motion",
      device: a.device,
      settings: a.settings,
      hands: a.hands,
      recordings_planned: a.planned,
      recordings_completed: completed.length,
      recordings_skipped: list.length - completed.length,
      low_quality: completed.filter((r) => r.low_quality).length,
      retries: list.reduce((sum, r) => sum + r.retries, 0),
      interruptions: a.interruptions,
      sensor: {
        samples: a.sensorStats.count,
        median_interval_ms: a.sensorStats.medianIntervalMs,
        max_gap_ms: a.sensorStats.maxGapMs,
      },
      // Fields every LAMP activity reports.
      correct_answers: completed.length,
      wrong_answers: list.length - completed.length,
      total_questions: list.length,
      score: a.planned ? Math.round((completed.length / a.planned) * 100) : 0,
      point: completed.length,
    },
    temporal_slices: [...list, ...(a.exited ? [{ type: "manual_exit", value: true }] : [])],
    ...a.fields,
  };
}
