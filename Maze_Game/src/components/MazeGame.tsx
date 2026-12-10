import React, { MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { GameSettings, MazeSpec } from "../game/settings";
import {
  Command,
  Context,
  FEEDBACK_MS,
  GameEvent,
  GameState,
  InputMode,
  MazeResult,
  PauseReason,
  advance,
  command,
  createState,
  go,
  pause,
  showMaze,
} from "../game/engine";
import { cellCenter } from "../game/maze";
import { BALL_RADIUS, Vec, WALL_HALF_WIDTH } from "../game/physics";
import { keyboardVelocity, tiltVelocity } from "../game/control";
import { mazeLayout, toCells, toScreen } from "../game/layout";
import { Calibration, SessionInfo } from "../game/results";
import { MotionSource, SensorStatus } from "../sensors/motionSource";
import { ScreenTilt, averageTilt, screenTilt } from "../sensors/tiltPointer";
import { useWakeLock } from "../sensors/useWakeLock";
import "./MazeGame.css";

// "both" is tilt, with a finger drag taking over while it touches the screen.
export type Mode = "tilt" | "pointer" | "both";

interface Props {
  settings: GameSettings;
  schedule: MazeSpec[];
  mode: Mode;
  sensor: MotionSource | null;
  sensorStatus: SensorStatus;
  session: MutableRefObject<SessionInfo>;
  onMaze: (result: MazeResult) => void;
  onDone: () => void;
}

// Calibration averages this much of the tilt stream after the tap.
const CALIBRATION_MS = 250;
const MAX_PIXEL_RATIO = 2;
const KEYS: Record<string, "left" | "right" | "up" | "down"> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

export const COLORS = {
  floor: "#F3F6FF",
  wall: "#3F4A63",
  start: "#DCE4FF",
  goalOuter: "#F9907B",
  goalInner: "#C75E5A",
  ball: "#7599FF",
  ballEdge: "#4E73E8",
  reached: "#43A047",
  text: "rgba(0, 0, 0, 0.75)",
};

function disc(ctx: CanvasRenderingContext2D, center: Vec, radius: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI);
  ctx.fill();
}

function draw(ctx: CanvasRenderingContext2D, g: GameState, size: { width: number; height: number }, now: number, timeUp: string) {
  ctx.clearRect(0, 0, size.width, size.height);
  const maze = g.maze;
  if (!maze || g.phase === "break" || g.phase === "done") return;
  const L = mazeLayout(size.width, size.height, maze);
  ctx.fillStyle = COLORS.floor;
  ctx.fillRect(L.left, L.top, maze.cols * L.cell, maze.rows * L.cell);

  const goal = toScreen(L, cellCenter(maze.goal));
  disc(ctx, toScreen(L, cellCenter(maze.start)), L.cell * 0.36, COLORS.start);
  disc(ctx, goal, L.cell * 0.36, COLORS.goalOuter);
  disc(ctx, goal, L.cell * 0.2, COLORS.goalInner);

  ctx.strokeStyle = COLORS.wall;
  ctx.lineWidth = Math.max(2, WALL_HALF_WIDTH * 2 * L.cell);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const s of maze.segments) {
    ctx.moveTo(L.left + s.x1 * L.cell, L.top + s.y1 * L.cell);
    ctx.lineTo(L.left + s.x2 * L.cell, L.top + s.y2 * L.cell);
  }
  ctx.stroke();

  if (g.phase === "feedback" && g.reached) {
    const p = Math.min(1, Math.max(0, 1 - (g.feedbackUntil - now) / FEEDBACK_MS));
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = COLORS.reached;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(goal.x, goal.y, L.cell * (0.4 + 0.8 * p), 0, 2 * Math.PI);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const ball = toScreen(L, g.ball);
  const r = BALL_RADIUS * L.cell;
  disc(ctx, ball, r, COLORS.ball);
  ctx.strokeStyle = COLORS.ballEdge;
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.stroke();
  ctx.globalAlpha = 0.55;
  disc(ctx, { x: ball.x - r * 0.35, y: ball.y - r * 0.35 }, r * 0.3, "#FFFFFF");
  ctx.globalAlpha = 1;

  if (g.phase === "feedback" && !g.reached) {
    ctx.font = "600 22px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const width = ctx.measureText(timeUp).width + 40;
    const center = { x: size.width / 2, y: L.top + (maze.rows * L.cell) / 2 };
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.fillRect(center.x - width / 2, center.y - 28, width, 56);
    ctx.fillStyle = COLORS.text;
    ctx.fillText(timeUp, center.x, center.y);
  }
}

export default function MazeGame({ settings, schedule, mode, sensor, sensorStatus, session, onMaze, onDone }: Props) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [breakIndex, setBreakIndex] = useState<number | null>(0);
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState<PauseReason | null>(null);
  const [done, setDone] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const running = breakIndex === null && paused === null && !done;
  const tilts = mode !== "pointer";
  const drags = mode !== "tilt";
  const runningRef = useRef(running);
  runningRef.current = running;

  const game = useRef<GameState>(createState());
  const size = useRef({ width: 0, height: 0 });
  const neutral = useRef<ScreenTilt | null>(null);
  const calibration = useRef<{ since: number; until: number; samples: ScreenTilt[]; reason: Calibration["reason"] } | null>(null);
  const keys = useRef({ left: false, right: false, up: false, down: false });
  const dragging = useRef(false);
  const callbacks = useRef({ onMaze, onDone });
  callbacks.current = { onMaze, onDone };
  const timeUp = useRef("");
  timeUp.current = t("TIME_UP");

  const context = useCallback((): Context => ({ schedule, settings }), [schedule, settings]);

  const handle = useCallback((events: GameEvent[]) => {
    for (const event of events) {
      if (event.kind === "maze") {
        const maze = game.current.maze;
        const cell = maze ? mazeLayout(size.current.width, size.current.height, maze).cell : 0;
        callbacks.current.onMaze({ ...event.result, cell_px: Math.round(cell * 10) / 10 });
      } else if (event.kind === "break") {
        setBreakIndex(event.index);
        setCurrent(event.index);
      } else {
        setDone(true);
        callbacks.current.onDone();
      }
    }
  }, []);

  const interrupt = useCallback(
    (reason: PauseReason) => {
      if (!runningRef.current) return;
      const g = game.current;
      if (g.phase === "play") {
        pause(g);
        const pauses = session.current.pauses;
        session.current.pauses = { ...pauses, [reason]: (pauses[reason] ?? 0) + 1 };
      }
      // A calibration in progress starts over on Continue.
      calibration.current = null;
      dragging.current = false;
      setPaused(reason);
    },
    [session]
  );

  const calibrate = (reason: Calibration["reason"]) => {
    sensor?.drain("orientation");
    const now = performance.now();
    calibration.current = { since: now, until: now + CALIBRATION_MS, samples: [], reason };
    command(game.current, { t: now, kind: "stop" });
  };

  // Tilt starts the clock once calibrated; pointer and keys start it now.
  const begin = (reason: "maze" | "resume") => {
    if (tilts) {
      calibrate(reason);
      return;
    }
    const now = performance.now();
    go(game.current, now);
    const v = keyboardVelocity(keys.current);
    if (v.x || v.y) command(game.current, { t: now, kind: "velocity", ...v, source: "keyboard" });
  };

  const onStartMaze = () => {
    showMaze(game.current, context());
    begin("maze");
    setBreakIndex(null);
  };

  const onContinue = () => {
    begin("resume");
    setPaused(null);
  };

  // Pointer input: the ball rolls toward the finger or mouse while it's pressed.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !drags) return;
    let active: number | null = null;
    const follow = (e: PointerEvent): Command | null => {
      const maze = game.current.maze;
      if (!maze) return null;
      const rect = canvas.getBoundingClientRect();
      const p = toCells(mazeLayout(size.current.width, size.current.height, maze), {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
      return { t: e.timeStamp, kind: "follow", x: p.x, y: p.y, source: (e.pointerType || "mouse") as InputMode };
    };
    const onDown = (e: PointerEvent) => {
      if (!runningRef.current) return;
      if (!session.current.pointerType) session.current.pointerType = (e.pointerType || "mouse") as SessionInfo["pointerType"];
      active = e.pointerId;
      dragging.current = true;
      try {
        canvas.setPointerCapture?.(e.pointerId);
      } catch (error) {
        // The pointer was already released.
      }
      const c = follow(e);
      if (c) command(game.current, c);
    };
    const onMove = (e: PointerEvent) => {
      if (!runningRef.current || e.pointerId !== active) return;
      const coalesced = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
      for (const ev of coalesced.length ? coalesced : [e]) {
        const c = follow(ev);
        if (c) command(game.current, c);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== active) return;
      active = null;
      dragging.current = false;
      if (runningRef.current) command(game.current, { t: e.timeStamp, kind: "stop" });
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    };
  }, [drags, session]);

  // Arrow keys, for computers.
  useEffect(() => {
    if (mode !== "pointer") return;
    const onKey = (e: KeyboardEvent) => {
      const key = KEYS[e.key];
      if (!key) return;
      e.preventDefault();
      const down = e.type === "keydown";
      if (keys.current[key] === down) return;
      keys.current = { ...keys.current, [key]: down };
      if (!runningRef.current) return;
      if (!session.current.pointerType) session.current.pointerType = "keyboard";
      const v = keyboardVelocity(keys.current);
      command(game.current, v.x || v.y ? { t: e.timeStamp, kind: "velocity", ...v, source: "keyboard" } : { t: e.timeStamp, kind: "stop" });
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, [mode, session]);

  // Canvas size. Positions are in cells, so a resize doesn't disturb the ball.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      size.current = { width: rect.width, height: rect.height };
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (ctx && !runningRef.current) draw(ctx, game.current, size.current, performance.now(), timeUp.current);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Pause when the page is hidden, the phone is turned sideways, or the sensor stops.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") interrupt("hidden");
    };
    const onPageHide = () => interrupt("hidden");
    const onOrientation = () => {
      const sideways = tilts && window.innerWidth > window.innerHeight;
      setLandscape(sideways);
      if (sideways) interrupt("rotated");
    };
    onOrientation();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("resize", onOrientation);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("resize", onOrientation);
    };
  }, [tilts, interrupt]);

  useEffect(() => {
    const stopped = sensorStatus === "paused" || sensorStatus === "stalled" || sensorStatus === "unavailable";
    if (tilts && running && stopped) interrupt("sensor");
  }, [tilts, running, sensorStatus, interrupt]);

  useWakeLock(tilts && !done);

  // The frame loop runs only while a maze is in play.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    if (!running) {
      draw(ctx, game.current, size.current, performance.now(), timeUp.current);
      return;
    }
    const feedTilt = () => {
      if (!sensor) return;
      for (const s of sensor.drain("orientation")) {
        const tilt = screenTilt(s);
        const cal = calibration.current;
        if (cal) {
          if (s.t >= cal.since) cal.samples.push(tilt);
          if (s.t >= cal.until) {
            neutral.current = averageTilt(cal.samples) ?? tilt;
            session.current.calibrations.push({ t: s.t, ...neutral.current, reason: cal.reason });
            calibration.current = null;
            go(game.current, s.t);
          }
          continue;
        }
        if (!neutral.current || dragging.current) continue;
        command(game.current, {
          t: s.t,
          kind: "velocity",
          ...tiltVelocity(tilt, neutral.current, settings.tilt_sensitivity),
          source: "tilt",
        });
      }
    };
    let frame = 0;
    const loop = () => {
      const now = performance.now();
      if (tilts) feedTilt();
      handle(advance(game.current, now, context()));
      draw(ctx, game.current, size.current, now, timeUp.current);
      if (runningRef.current) frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [running, tilts, sensor, settings, context, handle, session]);

  const canContinue = paused === "hidden" || (paused === "rotated" && !landscape) || (paused === "sensor" && sensorStatus === "streaming");

  return (
    <div className="maze-game">
      <canvas
        ref={canvasRef}
        className="maze-canvas"
        onClick={() => {
          if (mode === "tilt" && running && game.current.phase === "play") calibrate("recenter");
        }}
      />
      {!done && (
        <div className="maze-counter">
          {current + 1}/{schedule.length}
        </div>
      )}
      {breakIndex !== null && !done && (
        <div className="maze-overlay">
          <div className="maze-card">
            <h2>{t("MAZE_TITLE", { number: breakIndex + 1, total: schedule.length })}</h2>
            {tilts && <p className="maze-hint">{t("TILT_CALIBRATE")}</p>}
            {mode === "tilt" && <p className="maze-hint">{t("RECENTER_HINT")}</p>}
            <button className="maze-button" onClick={onStartMaze} disabled={tilts && landscape}>
              {t("START")}
            </button>
          </div>
        </div>
      )}
      {paused && (
        <div className="maze-overlay">
          <div className="maze-card">
            <h2>{t("PAUSED")}</h2>
            <p>{paused === "rotated" ? t("PORTRAIT_INSTRUCTION") : paused === "sensor" ? t("PAUSED_SENSOR") : t("PAUSED_HIDDEN")}</p>
            {tilts && <p className="maze-hint">{t("TILT_CALIBRATE_CONTINUE")}</p>}
            <button className="maze-button" onClick={onContinue} disabled={!canContinue}>
              {t("CONTINUE")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
