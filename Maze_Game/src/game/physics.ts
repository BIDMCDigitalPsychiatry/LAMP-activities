import { Segment } from "./maze";

export interface Vec {
  x: number;
  y: number;
}

// Sizes in cells.
export const BALL_RADIUS = 0.28;
export const WALL_HALF_WIDTH = 0.06;
const CLEARANCE = BALL_RADIUS + WALL_HALF_WIDTH;

// Moves the ball by `delta` and pushes it back out of any wall it overlaps.
// Walls act as capsules, so the ball slides along them and rolls around their
// ends. Steps must be small next to the ball; the engine's are under 0.02 cells.
export function moveBall(from: Vec, delta: Vec, segments: Segment[]): { pos: Vec; normals: Vec[] } {
  let x = from.x + delta.x;
  let y = from.y + delta.y;
  const normals: Vec[] = [];
  for (let pass = 0; pass < 3; pass++) {
    let pushed = false;
    for (const s of segments) {
      // Nearest point on an axis-aligned segment.
      const px = Math.min(Math.max(x, Math.min(s.x1, s.x2)), Math.max(s.x1, s.x2));
      const py = Math.min(Math.max(y, Math.min(s.y1, s.y2)), Math.max(s.y1, s.y2));
      let nx = x - px;
      let ny = y - py;
      let length = Math.hypot(nx, ny);
      if (length >= CLEARANCE) continue;
      if (length < 1e-9) {
        nx = from.x - px;
        ny = from.y - py;
        length = Math.hypot(nx, ny);
      }
      if (length < 1e-9) {
        nx = s.y1 === s.y2 ? 0 : 1;
        ny = s.y1 === s.y2 ? 1 : 0;
        length = 1;
      }
      nx /= length;
      ny /= length;
      x = px + nx * CLEARANCE;
      y = py + ny * CLEARANCE;
      normals.push({ x: nx, y: ny });
      pushed = true;
    }
    if (!pushed) break;
  }
  return { pos: { x, y }, normals };
}
