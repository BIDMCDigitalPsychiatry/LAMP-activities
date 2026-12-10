import React, { useMemo, useRef, useState } from "react";
import { AppBar, Box, Fab, IconButton, Toolbar, Typography, makeStyles } from "@material-ui/core";
import ArrowBackIcon from "@material-ui/icons/ArrowBack";
import ArrowForwardIcon from "@material-ui/icons/ArrowForward";
import RefreshIcon from "@material-ui/icons/Refresh";
import { useTranslation } from "react-i18next";
import { isMobile } from "react-device-detect";
import "./i18n";
import DartsGame, { Mode } from "./components/DartsGame";
import DartboardArt from "./components/DartboardArt";
import { InputMode, TrialResult } from "./game/engine";
import { buildResults, newSession } from "./game/results";
import { buildSchedule, normalizeSettings } from "./game/settings";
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

export default function App({ data }: { data: any }) {
  const classes = useStyles();
  const { t } = useTranslation();
  const settings = useMemo(() => normalizeSettings(data?.activity?.settings ?? data?.settings), [data]);
  const schedule = useMemo(() => buildSchedule(settings), [settings]);
  const sensor = useMotionSensor(isMobile, ["orientation"]);
  const [screen, setScreen] = useState<Screen>("intro");
  // Chosen when the game starts and kept for the whole session.
  const [mode, setMode] = useState<Mode>("pointer");
  const results = useRef<TrialResult[]>([]);
  const session = useRef(newSession());
  const startTime = useRef(Date.now());
  const sent = useRef(false);

  const inputMode = (): InputMode =>
    mode === "tilt" ? "tilt" : session.current.pointerType ?? (isMobile ? "touch" : "mouse");

  const send = (fields: object, exited: boolean) => {
    if (sent.current) return;
    sent.current = true;
    const payload = buildResults({
      results: results.current,
      settings,
      schedule,
      input: inputMode(),
      session: session.current,
      sensorStats: mode === "tilt" ? sensor.source.stats("orientation") : null,
      timestamp: Date.now(),
      duration: Date.now() - startTime.current,
      exited,
      fields,
    });
    window.parent.postMessage(JSON.stringify(payload), "*");
  };

  const tiltAvailable = isMobile && sensor.status !== "unavailable";
  const sensorReady = sensor.status === "streaming";
  const instruction = tiltAvailable ? t("INSTRUCTION_MOBILE") : isMobile ? t("INSTRUCTION_TOUCH") : t("INSTRUCTION");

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
          <DartboardArt />
          <p>{t("INTRO_NOTIFICATIONS")}</p>
          <Fab variant="extended" className={classes.button} onClick={() => setScreen("instructions")}>
            <Typography variant="h6">{t("NEXT")}</Typography>
          </Fab>
        </Box>
      )}

      {screen === "instructions" && (
        <Box className={classes.page}>
          <p>{instruction}</p>
          {isMobile && sensor.status === "unavailable" && <p className={classes.note}>{t("MOTION_UNAVAILABLE")}</p>}
          {/* Desktop Safari also asks for motion permission; computers don't use tilt. */}
          {isMobile && sensor.status === "needs-permission" ? (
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
                setMode(tiltAvailable ? "tilt" : "pointer");
                setScreen("game");
              }}
            >
              <Typography variant="h6">{t("START_GAME")}</Typography>
            </Fab>
          )}
        </Box>
      )}

      {screen === "game" && (
        <DartsGame
          settings={settings}
          schedule={schedule}
          mode={mode}
          sensor={mode === "tilt" ? sensor.source : null}
          sensorStatus={sensor.status}
          session={session}
          onTrial={(r) => results.current.push(r)}
          onDone={() => {
            send({ done: true }, false);
            setScreen("end");
          }}
        />
      )}

      {screen === "end" && (
        <Box className={classes.page}>
          <DartboardArt />
          <Typography variant="h3">{t("NICE_WORK")}</Typography>
        </Box>
      )}
    </div>
  );
}
