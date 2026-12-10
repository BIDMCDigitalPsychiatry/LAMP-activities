import { ScreenTilt } from "../sensors/tiltPointer";
import { Vec } from "./physics";

// Speeds are in cells per second, so control feels the same in every maze size.
export const MAX_SPEED = 4;
// Tilt from the calibrated position, in degrees, that gives full speed at sensitivity 1.
export const TILT_FOR_MAX_SPEED = 20;
// Smaller tilts are ignored, so a steady hand keeps the ball still.
export const DEAD_ZONE = 1.5;
export const KEYBOARD_SPEED = 3;
// Pointer control: speed per cell between the ball and the pointer.
const FOLLOW_GAIN = 12;
const FOLLOW_STOP = 0.05;

// Velocity control: the ball rolls toward the lowered side, faster the
// further the phone is tilted from where it was held at calibration.
export function tiltVelocity(tilt: ScreenTilt, neutral: ScreenTilt, sensitivity: number): Vec {
  const dx = tilt.x - neutral.x;
  const dy = tilt.y - neutral.y;
  const magnitude = Math.hypot(dx, dy);
  if (magnitude <= DEAD_ZONE) return { x: 0, y: 0 };
  const speed = Math.min(MAX_SPEED, ((magnitude - DEAD_ZONE) * sensitivity * MAX_SPEED) / (TILT_FOR_MAX_SPEED - DEAD_ZONE));
  return { x: (dx / magnitude) * speed, y: (dy / magnitude) * speed };
}

// The ball heads for the finger or mouse, slowing as it gets close.
export function followVelocity(ball: Vec, target: Vec): Vec {
  const dx = target.x - ball.x;
  const dy = target.y - ball.y;
  const d = Math.hypot(dx, dy);
  if (d < FOLLOW_STOP) return { x: 0, y: 0 };
  const speed = Math.min(MAX_SPEED, d * FOLLOW_GAIN);
  return { x: (dx / d) * speed, y: (dy / d) * speed };
}

export function keyboardVelocity(keys: { left: boolean; right: boolean; up: boolean; down: boolean }): Vec {
  const x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const y = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  const length = Math.hypot(x, y);
  return length ? { x: (x / length) * KEYBOARD_SPEED, y: (y / length) * KEYBOARD_SPEED } : { x: 0, y: 0 };
}
