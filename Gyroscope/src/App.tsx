import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppBar, Box, Fab, IconButton, Toolbar, Typography, makeStyles } from "@material-ui/core";
import ArrowBackIcon from "@material-ui/icons/ArrowBack";
import ArrowForwardIcon from "@material-ui/icons/ArrowForward";
import RefreshIcon from "@material-ui/icons/Refresh";
import { useTranslation } from "react-i18next";
import { isMobile } from "react-device-detect";
import i18n from "./i18n";
import DartsGame from "./components/DartsGame";
import { Input, TrialResult } from "./game/engine";
import DartboardArt from "./components/DartboardArt";
import { buildSchedule, normalizeSettings } from "./game/settings";
import { useTilt } from "./game/useTilt";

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

const average = (values: number[]) =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;

export default function App({ data }: { data: any }) {
  const classes = useStyles();
  const { t } = useTranslation();
  const settings = useMemo(() => normalizeSettings(data?.activity?.settings ?? data?.settings), [data]);
  const schedule = useMemo(() => buildSchedule(settings), [settings]);
  const tilt = useTilt(isMobile);
  const [screen, setScreen] = useState<Screen>("intro");
  const results = useRef<TrialResult[]>([]);
  const startTime = useRef(Date.now());
  const sent = useRef(false);
  const input: Input = tilt.status === "active" || tilt.status === "waiting" ? "tilt" : "mouse";

  useEffect(() => {
    i18n.changeLanguage(data?.configuration?.language ?? "en-US");
  }, [data]);

  const send = (fields: object, exited: boolean) => {
    if (sent.current) return;
    sent.current = true;
    const list = results.current;
    const hits = list.filter((r) => r.type).length;
    const hitRate = list.length ? Math.round((hits / list.length) * 100) : 0;
    window.parent.postMessage(
      JSON.stringify({
        timestamp: Date.now(),
        duration: Date.now() - startTime.current,
        static_data: {
          task_version: 2,
          input,
          settings,
          ...(settings.level ? { level: settings.level } : {}),
          total_trials: schedule.length,
          trials_completed: list.length,
          hits,
          hit_rate: hitRate,
          mean_abs_error: average(list.map((r) => Math.abs(r.value))),
          blocks: settings.blocks.map((b, i) => {
            const rs = list.filter((r) => r.level === i + 1);
            return {
              name: b.name,
              trials_completed: rs.length,
              hits: rs.filter((r) => r.type).length,
              mean_error: average(rs.map((r) => r.value)),
              mean_abs_error: average(rs.map((r) => Math.abs(r.value))),
            };
          }),
          // Fields every LAMP activity reports.
          correct_answers: hits,
          wrong_answers: list.length - hits,
          total_questions: list.length,
          score: hitRate,
          point: hits,
        },
        temporal_slices: [...list, ...(exited ? [{ type: "manual_exit", value: true }] : [])],
        ...fields,
      }),
      "*"
    );
  };

  const instruction =
    input === "tilt" || tilt.status === "needs-permission"
      ? t("INSTRUCTION_MOBILE")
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
          {isMobile && tilt.status === "unavailable" && <p className={classes.note}>{t("MOTION_UNAVAILABLE")}</p>}
          {tilt.status === "needs-permission" ? (
            <Fab variant="extended" className={classes.button} onClick={tilt.requestPermission}>
              <Typography variant="h6">{t("PERMISSION")}</Typography>
            </Fab>
          ) : (
            <Fab variant="extended" className={classes.button} onClick={() => setScreen("game")}>
              <Typography variant="h6">{t("START_GAME")}</Typography>
            </Fab>
          )}
        </Box>
      )}

      {screen === "game" && (
        <DartsGame
          settings={settings}
          schedule={schedule}
          input={input}
          tilt={tilt.reading}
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
