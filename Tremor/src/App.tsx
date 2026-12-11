import React, { useMemo, useRef, useState } from "react";
import { AppBar, Box, Fab, IconButton, Toolbar, Typography, makeStyles } from "@material-ui/core";
import ArrowBackIcon from "@material-ui/icons/ArrowBack";
import ArrowForwardIcon from "@material-ui/icons/ArrowForward";
import RefreshIcon from "@material-ui/icons/Refresh";
import { useTranslation } from "react-i18next";
import { isMobile, isTablet, osName, osVersion } from "react-device-detect";
import "./i18n";
import TremorSession from "./components/TremorSession";
import TremorArt from "./components/TremorArt";
import { unlockAudio } from "./components/cues";
import { buildPlan, handSequence, normalizeSettings } from "./game/settings";
import { DeviceInfo, InterruptReason, RecordingResult, buildResults } from "./game/results";
import { COUNTDOWN_MS } from "./game/timing";
import { useMotionSensor } from "./sensors/useMotionSensor";
import { useWakeLock } from "./sensors/useWakeLock";

const useStyles = makeStyles((theme) => ({
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    background: "#fff",
  },
  toolbar: {
    minHeight: 65,
    padding: "0 10px",
    "& h5": {
      flex: 1,
      color: "rgba(0, 0, 0, 0.75)",
      textAlign: "center",
      fontWeight: 600,
      fontSize: 18,
    },
  },
  page: {
    flex: 1,
    overflowY: "auto",
    padding: "24px 20px 40px",
    textAlign: "center",
    "& h3": {
      fontSize: 26,
      fontWeight: "bold",
      margin: "16px auto",
      maxWidth: 640,
      [theme.breakpoints.down("xs")]: { fontSize: 22 },
    },
    "& p": {
      fontSize: 18,
      lineHeight: 1.45,
      color: "rgba(0, 0, 0, 0.7)",
      margin: "16px auto",
      maxWidth: 560,
    },
  },
  note: {
    "&&": { color: "#7599FF" },
  },
  button: {
    background: "#7599FF",
    padding: "15px 25px",
    borderRadius: 40,
    minWidth: 200,
    boxShadow: "none",
    margin: "8px",
    "& h6": {
      textTransform: "none",
      fontSize: 16,
      color: "#FFFFFF",
      fontWeight: "bold",
    },
    "&:hover": { background: "#5783FF" },
  },
}));

type Screen = "intro" | "instructions" | "session" | "end";

const deviceInfo = (): DeviceInfo => ({
  type: isTablet ? "tablet" : isMobile ? "phone" : "computer",
  os: osName || null,
  os_version: osVersion || null,
  screen_width: window.screen?.width ?? 0,
  screen_height: window.screen?.height ?? 0,
});

// Rough time per recording besides the recording itself: reading the card and the countdown.
const OVERHEAD_S = 10 + COUNTDOWN_MS / 1000;

export default function App({ data }: { data: any }) {
  const classes = useStyles();
  const { t } = useTranslation();
  const settings = useMemo(() => normalizeSettings(data?.activity?.settings ?? data?.settings), [data]);
  const hands = useMemo(() => handSequence(settings, Math.random), [settings]);
  const plan = useMemo(() => buildPlan(settings, hands), [settings, hands]);
  const sensor = useMotionSensor(isMobile, ["motion"]);
  const [screen, setScreen] = useState<Screen>("intro");
  const [completed, setCompleted] = useState(0);
  const results = useRef<RecordingResult[]>([]);
  const interruptions = useRef<Partial<Record<InterruptReason, number>>>({});
  const startTime = useRef(Date.now());
  const sent = useRef(false);
  useWakeLock(screen === "session");

  const send = (fields: object, exited: boolean) => {
    if (sent.current) return;
    sent.current = true;
    const payload = buildResults({
      results: results.current,
      settings,
      hands,
      planned: plan.length,
      device: deviceInfo(),
      interruptions: interruptions.current,
      sensorStats: sensor.source.stats("motion"),
      timestamp: Date.now(),
      duration: Date.now() - startTime.current,
      exited,
      fields,
    });
    window.parent.postMessage(JSON.stringify(payload), "*");
  };

  const minutes = Math.max(1, Math.round((plan.length * (settings.duration_s + OVERHEAD_S)) / 60));
  const ready = sensor.status === "streaming";

  return (
    <div className={classes.root}>
      <AppBar position="static" style={{ background: "#fff", boxShadow: "0px 1px 1px #00000014" }}>
        <Toolbar className={classes.toolbar}>
          {!data?.noBack && (
            <IconButton aria-label="Back" onClick={() => send({ clickBack: true }, true)}>
              <ArrowBackIcon />
            </IconButton>
          )}
          <Typography variant="h5">{t("GAME_TITLE")}</Typography>
          <IconButton aria-label="Reload" onClick={() => window.location.reload()}>
            <RefreshIcon />
          </IconButton>
          {data?.forward && (
            <IconButton aria-label="Forward" onClick={() => send({ forward: true }, true)}>
              <ArrowForwardIcon />
            </IconButton>
          )}
        </Toolbar>
      </AppBar>

      {screen === "intro" && (
        <Box className={classes.page}>
          <Typography variant="h3">{t("INTRO_TITLE")}</Typography>
          <TremorArt />
          <p>{t("INTRO_TEXT", { count: minutes })}</p>
          <p>{t("INTRO_NOTIFICATIONS")}</p>
          <Fab variant="extended" className={classes.button} onClick={() => setScreen("instructions")}>
            <Typography variant="h6">{t("NEXT")}</Typography>
          </Fab>
        </Box>
      )}

      {screen === "instructions" && (
        <Box className={classes.page}>
          {!isMobile ? (
            <p>{t("NEEDS_PHONE")}</p>
          ) : sensor.status === "unavailable" ? (
            <p>{t("MOTION_UNAVAILABLE")}</p>
          ) : (
            <>
              <p>{t("INSTRUCTION")}</p>
              {sensor.status === "needs-permission" ? (
                <Fab variant="extended" className={classes.button} onClick={sensor.requestPermission}>
                  <Typography variant="h6">{t("PERMISSION")}</Typography>
                </Fab>
              ) : !ready ? (
                <p className={classes.note}>{t("WAITING_FOR_SENSOR")}</p>
              ) : (
                <Fab
                  variant="extended"
                  className={classes.button}
                  onClick={() => {
                    unlockAudio();
                    setScreen("session");
                  }}
                >
                  <Typography variant="h6">{t("BEGIN")}</Typography>
                </Fab>
              )}
            </>
          )}
        </Box>
      )}

      {screen === "session" && (
        <TremorSession
          plan={plan}
          settings={settings}
          sensor={sensor.source}
          sensorStatus={sensor.status}
          onResult={(r) => {
            results.current.push(r);
            if (r.type) setCompleted((n) => n + 1);
          }}
          onInterrupt={(reason) => {
            interruptions.current = { ...interruptions.current, [reason]: (interruptions.current[reason] ?? 0) + 1 };
          }}
          onDone={() => {
            send({ done: true }, false);
            setScreen("end");
          }}
        />
      )}

      {screen === "end" && (
        <Box className={classes.page}>
          <TremorArt />
          <Typography variant="h3">{t("DONE_TITLE")}</Typography>
          <p>{t("END_SUMMARY", { completed, total: plan.length })}</p>
        </Box>
      )}
    </div>
  );
}
