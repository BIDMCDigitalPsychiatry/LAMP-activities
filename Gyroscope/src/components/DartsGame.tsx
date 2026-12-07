import React, { MutableRefObject, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { GameSettings, Trial } from "../game/settings";
import { Point, distance, polar } from "../game/geometry";
import {
  FEEDBACK_MS,
  GameState,
  Input,
  Layout,
  TrialResult,
  createState,
  cursorFor,
  layout,
  startBlock,
  step,
} from "../game/engine";
import { TiltReading } from "../game/useTilt";
import "./DartsGame.css";

interface Props {
  settings: GameSettings;
  schedule: Trial[];
  input: Input;
  tilt: MutableRefObject<TiltReading | null>;
  onTrial: (result: TrialResult) => void;
  onDone: () => void;
}

const RAD = Math.PI / 180;
// Tilt, in degrees, that moves the dart from the start to the board at sensitivity 1.
const TILT_DEGREES_TO_TARGET = 15;
const TILT_SMOOTHING_MS = 40;
const SEARCH_HELP_AFTER_MS = 3000;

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
  ctx.strokeStyle = COLORS.boardInner;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI);
  ctx.stroke();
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
  hand: Point | null,
  L: Layout,
  trial: Trial,
  now: number,
  width: number,
  height: number,
  labels: { findStart: string; moveFaster: string }
) {
  ctx.clearRect(0, 0, width, height);
  const board = polar(L.start, trial.target_angle, L.reach);
  const handDistance = hand ? distance(L.start, hand) : Infinity;

  if (g.phase === "search" || g.phase === "hold" || g.phase === "break") {
    drawCircle(ctx, L.start, L.startRadius, g.phase === "hold" ? COLORS.start : COLORS.startFill, COLORS.start, 3);
  }
  if (g.phase === "search" && hand && handDistance > L.startRadius * 1.5) {
    drawCircle(ctx, L.start, handDistance, null, COLORS.ring, 2);
  }
  if (g.phase === "hold" && hand) drawDart(ctx, hand, 90, L.dartLength);
  if (g.phase === "reach" || g.phase === "feedback") drawBoard(ctx, board, L.boardRadius);
  if (g.phase === "reach" && hand && trial.feedback === "online") {
    drawDart(ctx, cursorFor(L, hand, trial), g.direction, L.dartLength);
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
    ctx.fillText(labels.moveFaster, width / 2, 36);
  }
  if (g.phase === "search" && now - g.searchSince > SEARCH_HELP_AFTER_MS) {
    ctx.fillStyle = COLORS.text;
    ctx.font = "16px sans-serif";
    wrapText(ctx, labels.findStart, width / 2, height - 80, width - 140, 22);
  }
}

export default function DartsGame({ settings, schedule, input, tilt, onTrial, onDone }: Props) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [breakBlock, setBreakBlock] = useState<number | null>(0);
  const [completed, setCompleted] = useState(0);
  const [portrait, setPortrait] = useState(true);
  const callbacks = useRef({ onTrial, onDone });
  callbacks.current = { onTrial, onDone };
  const labels = useRef({ findStart: "", moveFaster: "" });
  labels.current = {
    findStart: t(input === "tilt" ? "FIND_START_MOBILE" : "FIND_START"),
    moveFaster: t("MOVE_FASTER"),
  };
  const game = useRef<GameState>(createState());
  const pointer = useRef<Point | null>(null);
  const tiltState = useRef({
    neutral: null as { beta: number; gamma: number } | null,
    smoothed: null as Point | null,
    lastFrame: 0,
  });

  const recenter = () => {
    const r = tilt.current;
    tiltState.current.neutral = r ? { beta: r.beta, gamma: r.gamma } : null;
    tiltState.current.smoothed = null;
  };

  const onStartBlock = () => {
    if (input === "tilt") recenter();
    startBlock(game.current, performance.now());
    setBreakBlock(null);
  };

  useEffect(() => {
    const onResize = () => setPortrait(input !== "tilt" || window.innerHeight >= window.innerWidth);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [input]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let frame = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const onPointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    canvas.addEventListener("pointermove", onPointer);
    canvas.addEventListener("pointerdown", onPointer);

    // Maps tilt relative to the calibrated neutral to a point on screen.
    const tiltPoint = (now: number, L: Layout): Point | null => {
      const r = tilt.current;
      const ts = tiltState.current;
      if (!r) return null;
      if (!ts.neutral) ts.neutral = { beta: r.beta, gamma: r.gamma };
      const pxPerDegree = (L.reach * settings.tilt_sensitivity) / TILT_DEGREES_TO_TARGET;
      const target = {
        x: Math.min(width, Math.max(0, L.start.x + (r.gamma - ts.neutral.gamma) * pxPerDegree)),
        y: Math.min(height, Math.max(0, L.start.y + (r.beta - ts.neutral.beta) * pxPerDegree)),
      };
      const k = ts.smoothed ? 1 - Math.exp(-Math.max(0, now - ts.lastFrame) / TILT_SMOOTHING_MS) : 1;
      const s = ts.smoothed ?? target;
      ts.smoothed = { x: s.x + (target.x - s.x) * k, y: s.y + (target.y - s.y) * k };
      ts.lastFrame = now;
      return ts.smoothed;
    };

    const tick = (now: number) => {
      const g = game.current;
      const L = layout(width, height);
      const hand = input === "tilt" ? tiltPoint(now, L) : pointer.current;
      for (const event of step(g, now, hand, L, schedule, settings, input)) {
        if (event.kind === "trial") {
          callbacks.current.onTrial(event.result);
          setCompleted(event.result.item + 1);
        } else if (event.kind === "break") {
          setBreakBlock(event.block);
        } else {
          callbacks.current.onDone();
        }
      }
      const trial = schedule[Math.min(g.trial, schedule.length - 1)];
      draw(ctx, g, hand, L, trial, now, width, height, labels.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("pointerdown", onPointer);
    };
  }, [schedule, settings, input, tilt]);

  const blockInfo = breakBlock !== null ? settings.blocks[breakBlock] : null;

  return (
    <div className="darts-game">
      <canvas
        ref={canvasRef}
        className={`darts-canvas ${input === "mouse" ? "hide-pointer" : ""}`}
        onClick={() => {
          const phase = game.current.phase;
          if (input === "tilt" && (phase === "search" || phase === "hold")) recenter();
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
            {input === "tilt" && <p className="darts-hint">{t("TILT_CALIBRATE")}</p>}
            <button className="darts-button" onClick={onStartBlock}>
              {t("START")}
            </button>
          </div>
        </div>
      )}
      {!portrait && (
        <div className="darts-overlay">
          <div className="darts-card">
            <p>{t("PORTRAINT_INSTRUCTION")}</p>
          </div>
        </div>
      )}
    </div>
  );
}
