export type RotationMode = "none" | "fixed" | "interleaved";
export type Feedback = "online" | "endpoint" | "none";
export type Level = "Easy" | "Medium" | "Hard";

export interface Block {
  name: string;
  trials: number;
  rotation_mode: RotationMode;
  // Degrees, counterclockwise positive. Used when rotation_mode is "fixed".
  rotation: number;
  // Degrees. Used when rotation_mode is "interleaved".
  rotations: number[];
  // Times each interleaved angle is used; the remaining trials are unrotated.
  repeats: number;
  // Number of target positions, evenly spaced around the start.
  targets: number;
  // Direction of the first target in degrees: 0 = right, 90 = up.
  target_angle: number;
  feedback: Feedback;
}

export interface GameSettings {
  blocks: Block[];
  tilt_sensitivity: number;
  hold_time_ms: number;
  max_movement_time_ms: { mouse: number; tilt: number };
  record_paths: boolean;
  // Set when the blocks came from the legacy Easy/Medium/Hard setting.
  level?: Level;
}

export interface Trial {
  block: number;
  target_angle: number;
  rotation: number;
  feedback: Feedback;
}

const TARGET_COUNTS = [1, 2, 4, 8];
const LEVEL_ROTATIONS: Record<Level, number[]> = {
  Easy: [15, -15],
  Medium: [15, -15, 30, -30],
  Hard: [15, -15, 30, -30, 45, -45],
};

const block = (b: Partial<Block>): Block => ({
  name: "",
  trials: 20,
  rotation_mode: "none",
  rotation: 0,
  rotations: [],
  repeats: 1,
  targets: 4,
  target_angle: 90,
  feedback: "online",
  ...b,
});

// Placeholder defaults until researchers confirm block lengths and angles.
export const PRESETS: Record<string, Block[]> = {
  adaptation: [
    block({ name: "Baseline", trials: 20 }),
    block({ name: "Rotation", trials: 60, rotation_mode: "fixed", rotation: 30 }),
    block({ name: "Washout", trials: 20, feedback: "none" }),
  ],
  correction: [
    block({ name: "Baseline", trials: 20 }),
    block({
      name: "Perturbation",
      trials: 80,
      rotation_mode: "interleaved",
      rotations: [15, -15, 30, -30],
      repeats: 10,
    }),
  ],
};

// Recreates the original Gyroscope design for activities that only set a level.
export function legacyBlocks(level: Level): Block[] {
  return [
    block({ name: "Baseline", trials: 50, targets: 1, target_angle: 90 }),
    block({
      name: "Rotation",
      trials: 50,
      rotation_mode: "interleaved",
      rotations: LEVEL_ROTATIONS[level],
      repeats: 5,
      targets: 1,
      target_angle: 45,
    }),
  ];
}

const num = (v: any, fallback: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const oneOf = <T,>(v: any, options: readonly T[], fallback: T): T =>
  options.includes(v) ? v : fallback;

export function normalizeBlock(raw: any, index: number): Block {
  const b = raw && typeof raw === "object" ? raw : {};
  const rotations = Array.isArray(b.rotations)
    ? b.rotations.map(Number).filter((n: number) => Number.isFinite(n) && Math.abs(n) <= 90)
    : [];
  return {
    name: typeof b.name === "string" && b.name ? b.name : `Block ${index + 1}`,
    trials: Math.round(num(b.trials, 20, 1, 500)),
    rotation_mode: oneOf(b.rotation_mode, ["none", "fixed", "interleaved"] as const, "none"),
    rotation: num(b.rotation, 0, -90, 90),
    rotations,
    repeats: Math.round(num(b.repeats, 1, 1, 100)),
    targets: oneOf(Number(b.targets), TARGET_COUNTS, 4),
    target_angle: num(b.target_angle, 90, -360, 360),
    feedback: oneOf(b.feedback, ["online", "endpoint", "none"] as const, "online"),
  };
}

export function normalizeSettings(raw: any): GameSettings {
  const s = raw && typeof raw === "object" ? raw : {};
  const level = oneOf(s.level, ["Easy", "Medium", "Hard"] as const, undefined);
  const hasBlocks = Array.isArray(s.blocks) && s.blocks.length > 0;
  const mt = s.max_movement_time_ms ?? {};
  return {
    blocks: hasBlocks
      ? s.blocks.map(normalizeBlock)
      : legacyBlocks(level ?? "Easy"),
    tilt_sensitivity: num(s.tilt_sensitivity, 1, 0.25, 4),
    hold_time_ms: num(s.hold_time_ms, 500, 0, 3000),
    max_movement_time_ms: {
      mouse: num(mt.mouse, 600, 100, 10000),
      tilt: num(mt.tilt, 1500, 100, 10000),
    },
    record_paths: s.record_paths === true,
    ...(!hasBlocks ? { level: level ?? "Easy" } : {}),
  };
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function targetAngles(b: Block): number[] {
  return Array.from({ length: b.targets }, (_, k) =>
    (((b.target_angle + (k * 360) / b.targets) % 360) + 360) % 360
  );
}

export function blockRotations(b: Block, random: () => number = Math.random): number[] {
  if (b.rotation_mode === "fixed") return Array(b.trials).fill(b.rotation);
  if (b.rotation_mode !== "interleaved") return Array(b.trials).fill(0);
  const rotated = b.rotations.flatMap((r) => Array(b.repeats).fill(r)).slice(0, b.trials);
  const unrotated = Array(b.trials - rotated.length).fill(0);
  return shuffle([...rotated, ...unrotated], random);
}

// Targets cycle through every position in a shuffled order before repeating.
export function blockTargets(b: Block, random: () => number = Math.random): number[] {
  const angles = targetAngles(b);
  const out: number[] = [];
  while (out.length < b.trials) out.push(...shuffle(angles, random));
  return out.slice(0, b.trials);
}

export function buildSchedule(settings: GameSettings, random: () => number = Math.random): Trial[] {
  return settings.blocks.flatMap((b, i) => {
    const rotations = blockRotations(b, random);
    const targets = blockTargets(b, random);
    return rotations.map((rotation, t) => ({
      block: i,
      target_angle: targets[t],
      rotation,
      feedback: b.feedback,
    }));
  });
}
