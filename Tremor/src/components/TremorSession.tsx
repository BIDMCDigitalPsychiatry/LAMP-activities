import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MotionSource, SensorStatus } from "../sensors/motionSource";
import { GameSettings, PlannedRecording, Position } from "../game/settings";
import { toRecording } from "../game/recording";
import { InterruptReason, RecordingResult, recordingResult, skippedResult } from "../game/results";
import { COUNTDOWN_MS, SETTLE_MS } from "../game/timing";
import { cues, unlockAudio } from "./cues";
import PositionArt from "./PositionArt";
import "./TremorSession.css";

type Phase = "hand" | "ready" | "countdown" | "recording" | "interrupted";

const MOVING: Position[] = ["touch_nose", "queen_wave"];

interface Props {
  plan: PlannedRecording[];
  settings: GameSettings;
  sensor: MotionSource;
  sensorStatus: SensorStatus;
  onResult: (result: RecordingResult) => void;
  onInterrupt: (reason: InterruptReason) => void;
  onDone: () => void;
}

export default function TremorSession({ plan, settings, sensor, sensorStatus, onResult, onInterrupt, onDone }: Props) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("hand");
  const [reason, setReason] = useState<InterruptReason>("hidden");
  const [now, setNow] = useState(0);
  const retries = useRef(0);
  // The timer reads the stage from here, so it doesn't wait for a re-render.
  const stage = useRef<{ phase: Phase; start: number }>({ phase: "hand", start: 0 });
  const go = (next: Phase, start = stage.current.start) => {
    stage.current = { phase: next, start };
    setPhase(next);
  };
  const callbacks = useRef({ onResult, onInterrupt, onDone });
  callbacks.current = { onResult, onInterrupt, onDone };

  const planned = plan[index];
  const durationMs = settings.duration_s * 1000;
  const running = phase === "countdown" || phase === "recording";

  const advance = (next: number) => {
    retries.current = 0;
    if (next >= plan.length) {
      callbacks.current.onDone();
      return;
    }
    setIndex(next);
    go(plan[next].hand !== plan[next - 1]?.hand ? "hand" : "ready");
  };

  const skipHand = () => {
    let next = index;
    while (next < plan.length && plan[next].hand === planned.hand) {
      callbacks.current.onResult(skippedResult(next, plan[next]));
      next++;
    }
    advance(next);
  };

  // Finishes the current recording; read by the timer through a ref.
  const finish = (start: number) => {
    cues.end();
    const recording = toRecording(sensor.drain("motion"), start, start + durationMs);
    callbacks.current.onResult(recordingResult(index, planned, recording, durationMs, retries.current, settings.record_raw));
    advance(index + 1);
  };
  const latest = useRef({ go, finish, sensor, durationMs });
  latest.current = { go, finish, sensor, durationMs };

  const begin = () => {
    unlockAudio();
    const time = performance.now();
    setNow(time);
    go("countdown", time);
    cues.tick();
  };

  // Countdown, then the recording, timed on the same clock as the sensor events.
  useEffect(() => {
    if (!running) return;
    let lastTick = Math.ceil(COUNTDOWN_MS / 1000);
    const timer = window.setInterval(() => {
      const time = performance.now();
      setNow(time);
      const { go, finish, sensor, durationMs } = latest.current;
      const { phase: current, start } = stage.current;
      const elapsed = time - start;
      if (current === "countdown") {
        const left = Math.ceil((COUNTDOWN_MS - elapsed) / 1000);
        if (left < lastTick && left > 0) cues.tick();
        lastTick = left;
        if (elapsed >= COUNTDOWN_MS) {
          sensor.drain("motion");
          go("recording", time);
          cues.start();
        }
      } else if (current === "recording" && elapsed >= durationMs + SETTLE_MS) {
        window.clearInterval(timer);
        finish(start);
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [running]);

  // A hidden page or a stopped sensor spoils the recording; it's done again.
  useEffect(() => {
    if (!running) return;
    const stop = (why: InterruptReason) => {
      retries.current += 1;
      callbacks.current.onInterrupt(why);
      setReason(why);
      go("interrupted");
    };
    if (sensorStatus === "paused" || document.visibilityState === "hidden") stop("hidden");
    else if (sensorStatus === "stalled" || sensorStatus === "unavailable") stop("sensor");
    const onHidden = () => {
      if (document.visibilityState === "hidden") stop("hidden");
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onHidden);
    };
  }, [running, sensorStatus]);

  const handCount = plan.filter((p) => p.hand === planned.hand).length;
  const elapsed = now - stage.current.start;

  return (
    <div className="tremor-session">
      <div className="tremor-progress">
        {t(`HAND_${planned.hand.toUpperCase()}`)} · {t("TASK_TITLE", { number: index + 1, total: plan.length })}
      </div>

      {phase === "hand" && (
        <div className="tremor-card">
          <h2>{t(`HAND_${planned.hand.toUpperCase()}`)}</h2>
          <p>{t("HAND_INTRO", { count: handCount })}</p>
          <button className="tremor-button" onClick={() => go("ready")}>
            {t("NEXT")}
          </button>
          <button className="tremor-link" onClick={skipHand}>
            {t("SKIP_HAND")}
          </button>
        </div>
      )}

      {phase === "ready" && (
        <div className="tremor-card">
          <h2>{t(`POSITION_${planned.position.toUpperCase()}_TITLE`)}</h2>
          <PositionArt position={planned.position} hand={planned.hand} label={t(`POSITION_${planned.position.toUpperCase()}_TITLE`)} />
          <p>{t(`POSITION_${planned.position.toUpperCase()}`)}</p>
          <p className="tremor-hint">{t("TASK_HINT", { seconds: settings.duration_s })}</p>
          <button className="tremor-button" onClick={begin}>
            {t("START")}
          </button>
        </div>
      )}

      {phase === "countdown" && (
        <div className="tremor-card" aria-live="polite">
          <div className="tremor-count">{Math.max(1, Math.ceil((COUNTDOWN_MS - elapsed) / 1000))}</div>
          <p>{t("GET_READY")}</p>
        </div>
      )}

      {phase === "recording" && (
        <div className="tremor-card" aria-live="polite">
          <Ring fraction={Math.min(1, elapsed / durationMs)} label={String(Math.max(0, Math.ceil((durationMs - elapsed) / 1000)))} />
          <p>{t(MOVING.includes(planned.position) ? "KEEP_MOVING" : "HOLD_STILL")}</p>
        </div>
      )}

      {phase === "interrupted" && (
        <div className="tremor-card">
          <h2>{t("INTERRUPTED")}</h2>
          <p>{t(reason === "hidden" ? "INTERRUPTED_HIDDEN" : "INTERRUPTED_SENSOR")}</p>
          <button className="tremor-button" onClick={() => go("ready")} disabled={sensorStatus !== "streaming"}>
            {t("TRY_AGAIN")}
          </button>
        </div>
      )}
    </div>
  );
}

function Ring({ fraction, label }: { fraction: number; label: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg className="tremor-ring" viewBox="0 0 120 120" role="img" aria-label={label}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#E3E9FF" strokeWidth="10" />
      <circle
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke="#7599FF"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${c * fraction} ${c}`}
        transform="rotate(-90 60 60)"
      />
      <text x="60" y="70" textAnchor="middle" fontSize="30" fontWeight="bold" fill="rgba(0, 0, 0, 0.75)">
        {label}
      </text>
    </svg>
  );
}
