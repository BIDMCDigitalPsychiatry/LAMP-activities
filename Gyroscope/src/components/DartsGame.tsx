import React, { MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { GameSettings, Trial } from "../game/settings";
import { Point, RAD, distance, polar } from "../game/geometry";
import {
  AbortReason,
  Context,
  FEEDBACK_MS,
  GameEvent,
  GameState,
  TrialResult,
  abortTrial,
  createState,
  dartPosition,
  input,
  layout,
  startBlock,
  tick,
} from "../game/engine";
import { Calibration, SessionInfo } from "../game/results";
import { MotionSource, SensorStatus } from "../sensors/motionSource";
import { ScreenTilt, averageTilt, screenTilt, tiltToPoint } from "../sensors/tiltPointer";
import { useWakeLock } from "../sensors/useWakeLock";
import "./DartsGame.css";

export type Mode = "tilt" | "pointer";
type Pause = "hidden" | "rotated" | "sensor";

interface Props {
  settings: GameSettings;
  schedule: Trial[];
  mode: Mode;
  sensor: MotionSource | null;
  sensorStatus: SensorStatus;
  session: MutableRefObject<SessionInfo>;
  onTrial: (result: TrialResult) => void;
  onDone: () => void;
}

// Tilt, in degrees, that moves the dart from the start to the board at sensitivity 1.
const TILT_DEGREES_TO_TARGET = 15;
// Calibration averages this much of the tilt stream after the tap.
const CALIBRATION_MS = 250;
const SEARCH_HELP_AFTER_MS = 3000;
const MAX_PIXEL_RATIO = 2;

const COLORS = {
  start: "#7599FF",
  startFill: "#E3EAFF",
  ring: "#B0BEC5",
  boardOuter: "#F9907B",
  boardInner: "#C75E5A",
  shaft: "#37474F",
  flight: "#7599FF",
  hit: "#43A047",
  text: "rgba(0, 0, 0, 0.6)",
  warning: "#E53935",
};

function drawDart(ctx: CanvasRenderingContext2D, tip: Point, direction: number, length: number) {
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(-direction * RAD);
  const head = length * 0.22;
  ctx.strokeStyle = COLORS.shaft;
  ctx.lineWidth = Math.max(2, length * 0.07);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-length, 0);
  ctx.lineTo(-head * 0.6, 0);
  ctx.stroke();
  ctx.fillStyle = COLORS.shaft;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-head, -head * 0.35);
  ctx.lineTo(-head, head * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.flight;
  const f = length * 0.28;
  ctx.beginPath();
  ctx.moveTo(-length + f, 0);
  ctx.lineTo(-length - f * 0.15, -f * 0.55);
  ctx.lineTo(-length + f * 0.2, 0);
  ctx.lineTo(-length - f * 0.15, f * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCircle(ctx: CanvasRenderingContext2D, center: Point, radius: number, fill: string | null, stroke: string, width: number) {
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawBoard(ctx: CanvasRenderingContext2D, center: Point, radius: number) {
  const rings = [
    [1, COLORS.boardOuter],
    [0.72, "#FFFFFF"],
    [0.48, COLORS.boardOuter],
    [0.24, COLORS.boardInner],
  ] as const;
  for (const [scale, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius * scale, 0, 2 * Math.PI);
    ctx.fill();
  }
  drawCircle(ctx, center, radius, null, COLORS.boardInner, 1.5);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  // Languages written without spaces wrap per character.
  const spaced = text.includes(" ");
  const words = spaced ? text.split(" ") : Array.from(text);
  const join = spaced ? " " : "";
  let line = "";
  let lineY = y;
  for (const word of words) {
    const test = line ? `${line}${join}${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, lineY);
      line = word;
      lineY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, lineY);
}

function draw(
  ctx: CanvasRenderingContext2D,
  g: GameState,
  c: Context,
  now: number,
  size: { width: number; height: number },
  labels: { findStart: string; moveFaster: string },
  searchSince: number
) {
  const { L } = c;
  ctx.clearRect(0, 0, size.width, size.height);
  if (g.phase === "done") return;
  const trial = c.schedule[Math.min(g.trial, c.schedule.length - 1)];
  const board = polar(L.start, trial.target_angle, L.reach);
  const handDistance = g.hand ? distance(L.start, g.hand) : Infinity;

  if (g.phase === "search" || g.phase === "hold" || g.phase === "break") {
    drawCircle(ctx, L.start, L.startRadius, g.phase === "hold" ? COLORS.start : COLORS.startFill, COLORS.start, 3);
  }
  // The pointer is hidden, so a ring shows how far the hand is from the start.
  if (g.phase === "search" && g.hand && handDistance > L.startRadius * 1.5) {
    drawCircle(ctx, L.start, handDistance, null, COLORS.ring, 2);
  }
  if (g.phase === "reach" || g.phase === "feedback") drawBoard(ctx, board, L.boardRadius);
  const dart = dartPosition(g, c);
  if (dart && (g.phase === "hold" || trial.feedback === "online")) {
    // Pointing up during the hold, so the dart doesn't reveal where the board will appear.
    const direction = g.phase === "hold" ? 90 : !g.onsetTime ? trial.target_angle : g.direction;
    drawDart(ctx, dart, direction, L.dartLength);
  }
  if (g.phase === "feedback" && g.landing && trial.feedback !== "none") {
    if (g.hit) {
      const p = Math.min(1, (now - g.feedbackSince) / FEEDBACK_MS);
      ctx.globalAlpha = 1 - p;
      drawCircle(ctx, board, L.boardRadius * (1.1 + 0.8 * p), null, COLORS.hit, 4);
      ctx.globalAlpha = 1;
    }
    drawDart(ctx, g.landing, g.direction, L.dartLength);
  }
  ctx.textAlign = "center";
  if (now < g.tooSlowUntil) {
    ctx.fillStyle = COLORS.warning;
    ctx.font = "600 20px sans-serif";
    ctx.fillText(labels.moveFaster, size.width / 2, 36);
  }
  if (g.phase === "search" && now - searchSince > SEARCH_HELP_AFTER_MS) {
    ctx.fillStyle = COLORS.text;
    ctx.font = "16px sans-serif";
    wrapText(ctx, labels.findStart, size.width / 2, size.height - 80, size.width - 140, 22);
  }
}

export default function DartsGame({ settings, schedule, mode, sensor, sensorStatus, session, onTrial, onDone }: Props) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [breakBlock, setBreakBlock] = useState<number | null>(0);
  const [pause, setPause] = useState<Pause | null>(null);
  const [done, setDone] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [landscape, setLandscape] = useState(false);
  const running = breakBlock === null && pause === null && !done;
  const runningRef = useRef(running);
  runningRef.current = running;

  const game = useRef<GameState>(createState());
  const size = useRef({ width: 0, height: 0 });
  const searchSince = useRef(0);
  const neutral = useRef<ScreenTilt | null>(null);
  const calibration = useRef<{ since: number; until: number; samples: ScreenTilt[]; reason: Calibration["reason"] } | null>(null);
  const callbacks = useRef({ onTrial, onDone });
  callbacks.current = { onTrial, onDone };
  const labels = useRef({ findStart: "", moveFaster: "" });
  labels.current = {
    findStart: t(mode === "tilt" ? "FIND_START_MOBILE" : "FIND_START"),
    moveFaster: t("MOVE_FASTER"),
  };

  const context = useCallback(
    (): Context => ({
      L: layout(size.current.width, size.current.height),
      schedule,
      settings,
      input: mode === "tilt" ? "tilt" : session.current.pointerType ?? "mouse",
    }),
    [schedule, settings, mode, session]
  );

  const handle = useCallback(
    (events: GameEvent[]) => {
      for (const event of events) {
        if (event.kind === "trial") {
          callbacks.current.onTrial(event.result);
          setCompleted(event.result.item + 1);
        } else if (event.kind === "break") {
          setBreakBlock(event.block);
        } else if (event.kind === "done") {
          setDone(true);
          callbacks.current.onDone();
        } else {
          session.current.aborted = { ...game.current.aborted };
        }
      }
    },
    [session]
  );

  const interrupt = useCallback(
    (reason: AbortReason) => {
      if (runningRef.current) handle(abortTrial(game.current, reason));
    },
    [handle]
  );

  const calibrate = (reason: Calibration["reason"]) => {
    sensor?.drain("orientation");
    const now = performance.now();
    calibration.current = { since: now, until: now + CALIBRATION_MS, samples: [], reason };
    const g = game.current;
    g.hand = null;
    if (g.phase === "hold") g.phase = "search";
  };

  const resume = () => {
    startBlock(game.current);
    searchSince.current = performance.now();
    if (mode === "tilt") calibrate(breakBlock !== null ? "block" : "resume");
  };

  const onStartBlock = () => {
    resume();
    setBreakBlock(null);
  };

  const onContinue = () => {
    resume();
    setPause(null);
  };

  // Pointer input: every coalesced event, with its own timestamp.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mode !== "pointer") return;
    const onMove = (e: PointerEvent) => {
      if (!runningRef.current) return;
      if (!session.current.pointerType) session.current.pointerType = (e.pointerType || "mouse") as SessionInfo["pointerType"];
      const rect = canvas.getBoundingClientRect();
      const coalesced = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
      for (const ev of coalesced.length ? coalesced : [e]) {
        handle(input(game.current, { t: ev.timeStamp, x: ev.clientX - rect.left, y: ev.clientY - rect.top }, context()));
      }
    };
    const onLost = (e: PointerEvent) => {
      if (runningRef.current && (e.type === "pointerleave" || e.pointerType !== "mouse")) {
        handle(input(game.current, null, context()));
      }
    };
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onMove);
    canvas.addEventListener("pointerup", onLost);
    canvas.addEventListener("pointercancel", onLost);
    canvas.addEventListener("pointerleave", onLost);
    return () => {
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onMove);
      canvas.removeEventListener("pointerup", onLost);
      canvas.removeEventListener("pointercancel", onLost);
      canvas.removeEventListener("pointerleave", onLost);
    };
  }, [mode, handle, context, session]);

  // Canvas size. A resize mid-throw drops the throw.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let first = true;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      size.current = { width: rect.width, height: rect.height };
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (!first) interrupt("resize");
      first = false;
      if (ctx && !runningRef.current) draw(ctx, game.current, context(), performance.now(), size.current, labels.current, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [interrupt, context]);

  // Pause when the page is hidden, the phone is turned sideways, or the sensor stops.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden" && runningRef.current) {
        interrupt("hidden");
        setPause("hidden");
      }
    };
    const onPageHide = () => {
      if (runningRef.current) {
        interrupt("hidden");
        setPause("hidden");
      }
    };
    const onOrientation = () => {
      const sideways = mode === "tilt" && window.innerWidth > window.innerHeight;
      setLandscape(sideways);
      if (sideways && runningRef.current) {
        interrupt("rotated");
        setPause("rotated");
      }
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
  }, [mode, interrupt]);

  useEffect(() => {
    const stopped = sensorStatus === "paused" || sensorStatus === "stalled" || sensorStatus === "unavailable";
    if (mode === "tilt" && running && stopped) {
      interrupt("sensor");
      setPause("sensor");
    }
  }, [mode, running, sensorStatus, interrupt]);

  useWakeLock(mode === "tilt" && breakBlock === null && !done);

  // The frame loop runs only while a block is in play.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    if (!running) {
      draw(ctx, game.current, context(), performance.now(), size.current, labels.current, 0);
      return;
    }
    const feedTilt = (c: Context) => {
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
          }
          continue;
        }
        if (!neutral.current) continue;
        const point = tiltToPoint(tilt, neutral.current, {
          origin: c.L.start,
          reach: c.L.reach,
          degreesToReach: TILT_DEGREES_TO_TARGET,
          sensitivity: settings.tilt_sensitivity,
          width: size.current.width,
          height: size.current.height,
        });
        handle(input(game.current, { t: s.t, ...point }, c));
      }
    };
    let frame = 0;
    const loop = (now: number) => {
      const g = game.current;
      const c = context();
      if (mode === "tilt") feedTilt(c);
      const before = g.phase;
      handle(tick(g, now, c));
      if (g.phase === "search" && before !== "search") searchSince.current = now;
      draw(ctx, g, c, now, size.current, labels.current, searchSince.current);
      if (runningRef.current) frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [running, mode, sensor, settings, context, handle, session]);

  const blockInfo = breakBlock !== null && !done ? settings.blocks[breakBlock] : null;
  const canContinue =
    pause === "hidden" ||
    (pause === "rotated" && !landscape) ||
    (pause === "sensor" && sensorStatus === "streaming");

  return (
    <div className="darts-game">
      <canvas
        ref={canvasRef}
        className={`darts-canvas ${mode === "pointer" ? "hide-pointer" : ""}`}
        onClick={() => {
          const phase = game.current.phase;
          if (mode === "tilt" && running && (phase === "search" || phase === "hold")) calibrate("recenter");
        }}
      />
      <div className="darts-counter">
        {completed}/{schedule.length}
      </div>
      {blockInfo && (
        <div className="darts-overlay">
          <div className="darts-card">
            <h2>{t("SET_TITLE", { number: breakBlock + 1, total: settings.blocks.length })}</h2>
            <p>{t("SET_THROWS", { count: blockInfo.trials })}</p>
            <p>{t(`FEEDBACK_${blockInfo.feedback.toUpperCase()}`)}</p>
            {mode === "tilt" && <p className="darts-hint">{t("TILT_CALIBRATE")}</p>}
            <button className="darts-button" onClick={onStartBlock} disabled={mode === "tilt" && landscape}>
              {t("START")}
            </button>
          </div>
        </div>
      )}
      {pause && (
        <div className="darts-overlay">
          <div className="darts-card">
            <h2>{t("PAUSED")}</h2>
            <p>
              {pause === "rotated"
                ? t("PORTRAINT_INSTRUCTION")
                : pause === "sensor"
                ? t("PAUSED_SENSOR")
                : t("PAUSED_HIDDEN")}
            </p>
            {mode === "tilt" && <p className="darts-hint">{t("TILT_CALIBRATE_CONTINUE")}</p>}
            <button className="darts-button" onClick={onContinue} disabled={!canContinue}>
              {t("CONTINUE")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
