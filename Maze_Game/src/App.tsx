import React, { useMemo, useRef, useState } from "react";
import { AppBar, Box, Fab, IconButton, Toolbar, Typography, makeStyles } from "@material-ui/core";
import ArrowBackIcon from "@material-ui/icons/ArrowBack";
import ArrowForwardIcon from "@material-ui/icons/ArrowForward";
import RefreshIcon from "@material-ui/icons/Refresh";
import { useTranslation } from "react-i18next";
import { isMobile, isTablet, osName, osVersion } from "react-device-detect";
import "./i18n";
import MazeGame, { Mode } from "./components/MazeGame";
import MazeArt from "./components/MazeArt";
import { MazeResult } from "./game/engine";
import { DeviceInfo, SessionInput, buildResults, newSession } from "./game/results";
import { SET_SEEDS, buildSchedule, normalizeSettings } from "./game/settings";
import { randomSeed } from "./game/random";
import { useMotionSensor } from "./sensors/useMotionSensor";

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

type Screen = "intro" | "instructions" | "game" | "end";

const deviceInfo = (): DeviceInfo => ({
  type: isTablet ? "tablet" : isMobile ? "phone" : "computer",
  os: osName || null,
  os_version: osVersion || null,
  screen_width: window.screen?.width ?? 0,
  screen_height: window.screen?.height ?? 0,
});

export default function App({ data }: { data: any }) {
  const classes = useStyles();
  const { t } = useTranslation();
  const settings = useMemo(() => normalizeSettings(data?.activity?.settings ?? data?.settings), [data]);
  const seed = useMemo(() => (settings.maze_set === "random" ? randomSeed() : SET_SEEDS[settings.maze_set]), [settings]);
  const schedule = useMemo(() => buildSchedule(settings, seed), [settings, seed]);
  const wantsTilt = isMobile && settings.input !== "drag";
  const sensor = useMotionSensor(wantsTilt, ["orientation"]);
  const [screen, setScreen] = useState<Screen>("intro");
  // Chosen when the game starts and kept for the whole session.
  const [mode, setMode] = useState<Mode>("pointer");
  const [completed, setCompleted] = useState(0);
  const results = useRef<MazeResult[]>([]);
  const session = useRef(newSession());
  const startTime = useRef(Date.now());
  const sent = useRef(false);

  const inputMode = (): SessionInput =>
    mode !== "pointer" ? mode : session.current.pointerType ?? (isMobile ? "touch" : "mouse");

  const send = (fields: object, exited: boolean) => {
    if (sent.current) return;
    sent.current = true;
    const payload = buildResults({
      results: results.current,
      settings,
      schedule,
      seed,
      input: inputMode(),
      device: deviceInfo(),
      session: session.current,
      sensorStats: mode !== "pointer" ? sensor.source.stats("orientation") : null,
      timestamp: Date.now(),
      duration: Date.now() - startTime.current,
      exited,
      fields,
    });
    window.parent.postMessage(JSON.stringify(payload), "*");
  };

  const tiltAvailable = wantsTilt && sensor.status !== "unavailable";
  const sensorReady = sensor.status === "streaming";
  const instruction = tiltAvailable
    ? t(settings.input === "both" ? "INSTRUCTION_BOTH" : "INSTRUCTION_MOBILE")
    : isMobile
    ? t("INSTRUCTION_TOUCH")
    : t("INSTRUCTION");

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
          <MazeArt />
          <p>{t("INTRO_NOTIFICATIONS")}</p>
          <Fab variant="extended" className={classes.button} onClick={() => setScreen("instructions")}>
            <Typography variant="h6">{t("NEXT")}</Typography>
          </Fab>
        </Box>
      )}

      {screen === "instructions" && (
        <Box className={classes.page}>
          <p>{instruction}</p>
          {wantsTilt && sensor.status === "unavailable" && <p className={classes.note}>{t("MOTION_UNAVAILABLE")}</p>}
          {/* Desktop Safari also asks for motion permission; computers don't use tilt. */}
          {wantsTilt && sensor.status === "needs-permission" ? (
            <Fab variant="extended" className={classes.button} onClick={sensor.requestPermission}>
              <Typography variant="h6">{t("PERMISSION")}</Typography>
            </Fab>
          ) : tiltAvailable && !sensorReady ? (
            <p className={classes.note}>{t("WAITING_FOR_SENSOR")}</p>
          ) : (
            <Fab
              variant="extended"
              className={classes.button}
              onClick={() => {
                setMode(!tiltAvailable ? "pointer" : settings.input === "both" ? "both" : "tilt");
                setScreen("game");
              }}
            >
              <Typography variant="h6">{t("START_GAME")}</Typography>
            </Fab>
          )}
        </Box>
      )}

      {screen === "game" && (
        <MazeGame
          settings={settings}
          schedule={schedule}
          mode={mode}
          sensor={mode !== "pointer" ? sensor.source : null}
          sensorStatus={sensor.status}
          session={session}
          onMaze={(r) => {
            results.current.push(r);
            if (r.type) setCompleted((n) => n + 1);
          }}
          onDone={() => {
            send({ done: true }, false);
            setScreen("end");
          }}
        />
      )}

      {screen === "end" && (
        <Box className={classes.page}>
          <MazeArt />
          <Typography variant="h3">{t("NICE_WORK")}</Typography>
          <p>{t("END_SUMMARY", { completed, total: schedule.length })}</p>
        </Box>
      )}
    </div>
  );
}
