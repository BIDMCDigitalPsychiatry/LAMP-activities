// Screen coordinates: x right, y down. Angles are in degrees, 0 = right,
// 90 = up, counterclockwise positive, as a participant sees the screen.
export interface Point {
  x: number;
  y: number;
}

export const RAD = Math.PI / 180;

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export const wrapDegrees = (a: number) => {
  const w = ((((a + 180) % 360) + 360) % 360) - 180;
  return w === -180 ? 180 : w;
};

export const angleOf = (origin: Point, p: Point) =>
  Math.atan2(origin.y - p.y, p.x - origin.x) / RAD;

export const polar = (origin: Point, angle: number, r: number): Point => ({
  x: origin.x + r * Math.cos(angle * RAD),
  y: origin.y - r * Math.sin(angle * RAD),
});

export function rotateAround(origin: Point, p: Point, angle: number): Point {
  const c = Math.cos(angle * RAD);
  const s = Math.sin(angle * RAD);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return { x: origin.x + dx * c + dy * s, y: origin.y - dx * s + dy * c };
}

// How far along p0 -> p1 (0 to 1) the segment first reaches distance r from origin.
export function crossingFraction(origin: Point, p0: Point, p1: Point, r: number): number {
  const fx = p0.x - origin.x;
  const fy = p0.y - origin.y;
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const a = dx * dx + dy * dy;
  if (a === 0) return 1;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return 1;
  return Math.min(1, Math.max(0, (-b + Math.sqrt(disc)) / (2 * a)));
}

// Where the segment p0 -> p1 first reaches distance r from origin.
export function crossing(origin: Point, p0: Point, p1: Point, r: number): Point {
  const k = crossingFraction(origin, p0, p1, r);
  return { x: p0.x + (p1.x - p0.x) * k, y: p0.y + (p1.y - p0.y) * k };
}
