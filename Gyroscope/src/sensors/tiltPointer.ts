// Turns phone tilt into a point on screen. Pure functions, so they can be
// tested and reused by any tilt-controlled activity.

export interface Point {
  x: number;
  y: number;
}

// Tilt along the screen's axes, in degrees: x positive when the right side of
// the screen is lowered, y positive when the bottom is lowered.
export type ScreenTilt = Point;

export function screenTilt(s: { pitch: number; roll: number; screenAngle: number }): ScreenTilt {
  switch (s.screenAngle) {
    case 90:
      return { x: s.pitch, y: -s.roll };
    case 180:
      return { x: -s.roll, y: -s.pitch };
    case 270:
      return { x: -s.pitch, y: s.roll };
    default:
      return { x: s.roll, y: s.pitch };
  }
}

export function averageTilt(tilts: ScreenTilt[]): ScreenTilt | null {
  if (!tilts.length) return null;
  const sum = tilts.reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y }), { x: 0, y: 0 });
  return { x: sum.x / tilts.length, y: sum.y / tilts.length };
}

export interface TiltMapping {
  origin: Point;
  // Screen distance, in px, that `degreesToReach` of tilt moves the point.
  reach: number;
  degreesToReach: number;
  sensitivity: number;
  width: number;
  height: number;
}

// Position control: the point sits at `origin` when the phone is held at
// `neutral`, and moves away in proportion to the tilt from there.
export function tiltToPoint(tilt: ScreenTilt, neutral: ScreenTilt, m: TiltMapping): Point {
  const pxPerDegree = (m.reach * m.sensitivity) / m.degreesToReach;
  return {
    x: Math.min(m.width, Math.max(0, m.origin.x + (tilt.x - neutral.x) * pxPerDegree)),
    y: Math.min(m.height, Math.max(0, m.origin.y + (tilt.y - neutral.y) * pxPerDegree)),
  };
}
