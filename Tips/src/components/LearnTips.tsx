// Core Imports
import React from "react"
import { useState, useEffect } from "react";
import {
  Typography,
  makeStyles,
  Box,
  Grid,
  IconButton,
  Container,
  AppBar,
  Toolbar,
  Icon,
} from "@material-ui/core";
import ResponsiveDialog from "./ResponsiveDialog";
import TipNotification from "./TipNotification";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

const useStyles = makeStyles((theme) => ({
  topicon: {
    minWidth: 180,
    minHeight: 180,
    [theme.breakpoints.down("xs")]: {
      minWidth: 180,
      minHeight: 180,
    },
  },
  root2: {
    maxWidth: 345,
    margin: "16px",
    maxLength: 500,
  },
  media: {
    height: 200,
  },
  header: {
    background: "#FFF9E5",
    padding: "0 20px 20px 20px",
    [theme.breakpoints.up("sm")]: {
      textAlign: "center",
    },
    "& h2": {
      fontSize: 25,
      fontWeight: 600,
      color: "rgba(0, 0, 0, 0.75)",
    },
  },
  headerIcon: { textAlign: "center" },
  tipscontentarea: {
    padding: 20,
    "& h3": {
      fontWeight: "bold",
      fontSize: "16px",
      marginBottom: "15px",
    },
    "& p": {
      fontSize: "14px",
      lineHeight: "20px",
      color: "rgba(0, 0, 0, 0.75)",
    },
  },
  tipStyle: {
    background: "#FFF9E5",
    borderRadius: "10px",
    padding: "20px 20px 20px 20px",
    textAlign: "justify",
    margin: "20px auto 0px",
    "& h6": { fontSize: 16, fontWeight: 600, color: "rgba(0, 0, 0, 0.75)" },
  },
  toolbardashboard: {
    minHeight: 65,
    padding: "0 10px",
    "& h5": {
      color: "rgba(0, 0, 0, 0.75)",
      textAlign: "center",
      fontWeight: "600",
      fontSize: 18,
      width: "calc(100% - 96px)",
    },
  },
  rightArrow: {
    maxWidth: 50,
    padding: "15px 12px 11px 12px !important",
    "& svg": { color: "rgba(0, 0, 0, 0.5)" },
  },
  lineyellow: {
    background: "#FFD645",
    height: "3px",
  },
  linegreen: {
    background: "#65CEBF",
    height: "3px",
  },
  linered: {
    background: "#FF775B",
    height: "3px",
  },
  lineblue: {
    background: "#86B6FF",
    height: "3px",
  },
  likebtn: {
    fontStyle: "italic",
    padding: 6,
    margin: "0 5px",
    "&:hover": { background: "#FFD645" },
    "& label": {
      position: "absolute",
      bottom: -18,
      fontSize: 12,
    },
  },
  active: {
    background: "#FFD645",
  },
  howFeel: {
    fontSize: 14,
    color: "rgba(0, 0, 0, 0.5)",
    fontStyle: "italic",
    textAlign: "center",
    marginBottom: 10,
  },
  btnyellow: {
    background: "#FFD645",
    borderRadius: "40px",
    minWidth: "200px",
    boxShadow: "0px 10px 15px rgba(255, 214, 69, 0.25)",
    lineHeight: "38px",
    marginTop: "12%",
    cursor: "pointer",
    textTransform: "capitalize",
    fontSize: "16px",
    color: "rgba(0, 0, 0, 0.75)",
    "& span": { cursor: "pointer" },
    "&:hover": {
      background: "#FFD645",
      boxShadow:
        "0px 2px 4px -1px rgba(0,0,0,0.2), 0px 4px 5px 0px rgba(0,0,0,0.14), 0px 1px 10px 0px rgba(0,0,0,0.12)",
    },
  },
  colorLine: { maxWidth: 115 },
  titleText: {marginTop: "8px"}
}));

export default function LearnTips({ ...props }) {
  const classes = useStyles();
  const [openDialog, setOpenDialog] = useState(false);
  const [title, setTitle] = useState(null);
  const [details, setDetails] = useState(null);
  const [images, setImages] = useState(null);
  const [settings, setSettings] = useState([]);
  const [activityData, setActivityData] = useState<any>(null);
  const [results, setResults] = useState<Record<number, string>>({});
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const { t } = useTranslation();
  const storageKey = `learnTips:${props.data?.activity?.name ?? props.data?.name ?? "default"}`;

  useEffect(() => {
    const propsData = props.data;
    const settingsData = propsData.activity?.settings ?? propsData.settings ?? {};
    const configuration = propsData.configuration;
    const langugae = configuration
      ? configuration.hasOwnProperty("language")
        ? configuration.language
        : "en-US"
      : "en-US";
    i18n.changeLanguage(langugae);
    setSettings(settingsData);
    setActivityData(propsData.activity ?? propsData ? propsData : {});
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) setResults(JSON.parse(raw));
    } catch (e) {
      console.warn("Could not load tip progress:", e);
    }
  }, []);

  const saveResults = (next: Record<number, string>) => {
    // eslint-disable-next-line no-restricted-globals
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch (e) {
      console.warn("Could not save tip progress:", e);
    }
  };

  const clearResults = () => {
    // eslint-disable-next-line no-restricted-globals
    try {
      sessionStorage.removeItem(storageKey);
    } catch (e) {
      console.warn("Could not clear tip progress:", e);
    }
  };

  const completeMarkingTips = (statuses: { [index: number]: string }) => {
    clearResults();
    // eslint-disable-next-line no-restricted-globals
    parent.postMessage(
      JSON.stringify({
        timestamp: new Date().getTime(),
        static_data: {
          sentiments: settings.map((s: any, i: number) => ({
            index: i,
            tip: s.title,
            sentiment: statuses[i],
          })),
          completed: true,
        },
        temporal_slices: [],
      }),
      "*"
    )    
  };

  const backToParentTips = () => {
    // eslint-disable-next-line no-restricted-globals 
    /*eslint no-restricted-globals: ["error", "event"]*/
    const completedCount = Object.keys(results).length;

    if (completedCount === 0) {
      // Navigate back, no tips completed
      parent.postMessage(JSON.stringify({ clickBack: true }), "*");
      return;
    };

    // Some tips done: save them then navigate back
    parent.postMessage(
      JSON.stringify({
        timestamp: new Date().getTime(),
        static_data: {
          sentiments: settings
            .map((s: any, i: number) => ({
              index: i,
              tip: s.title,
              sentiment: results[i],
            }))
            .filter((entry) => entry.sentiment !== undefined),
          completed: false,
        },
        temporal_slices: [],
        clickBack: true,
      }),
      "*"
    );
  };

  return (
    <Container>
      <Box pb={4}>
        <Grid container spacing={4}>
          <Grid item xs  className={classes.rightArrow}>
          <IconButton aria-label="Back" onClick={() => backToParentTips()}>
              <Icon>arrow_back</Icon>
            </IconButton>
          </Grid>
          <Grid item xs>
            <Typography variant="h6" className={classes.titleText}>{activityData ? t(activityData.name) : ""}</Typography>
          </Grid>
        </Grid>

        <Grid container direction="row" alignItems="stretch">
          {settings.length > 0
            ? settings.map((detail: any, index: any) => (
                <Grid
                  key={index}
                  container
                  direction="row"
                  justify="center"
                  alignItems="center"
                >
                  <Grid item lg={6} sm={12} xs={12}>
                    <Box
                      className={classes.tipStyle}
                      onClick={() => {
                        setOpenDialog(true);
                        setOpenIndex(index);
                        setTitle(detail.title);
                        setDetails(detail.text);
                        setImages(detail.image);
                      }}
                    >
                      <div>
                        <Grid container spacing={3}>
                          <Grid item xs lg>
                            <Typography variant="h6">
                              {t(detail.title)}
                            </Typography>
                          </Grid>
                          <Grid item xs lg className={classes.rightArrow}>
                            <Icon>{results[index] !== undefined ? "check_circle" : "chevron_right"}</Icon>
                          </Grid>
                        </Grid>
                      </div>
                    </Box>
                  </Grid>
                </Grid>
              ))
            : ""}
        </Grid>
      </Box>
      <ResponsiveDialog
        transient={false}
        animate
        fullScreen
        open={openDialog}
        onClose={() => {
          setOpenDialog(false);
        }}
      >
        <AppBar
          position="static"
          style={{ background: "#FFF9E5", boxShadow: "none" }}
        >
          <Toolbar className={classes.toolbardashboard}>
            <IconButton
              onClick={() => setOpenDialog(false)}
              color="default"
              aria-label="Menu"
            >
              <Icon>arrow_back</Icon>
            </IconButton>
          </Toolbar>
        </AppBar>
        <TipNotification
          title={title}
          details={details}
          icon={!!activityData ? activityData.icon : null}
          images={images}
          onComplete={(status: string) => {
            setOpenDialog(false);
            if (openIndex === null) return;
            const next = { ...results, [openIndex]: status };
            setResults(next);
            saveResults(next);
            if (settings.length > 0 && Object.keys(next).length === settings.length) {
              completeMarkingTips(next);
            } else {
              saveResults(next);
            }
          }}
        />
      </ResponsiveDialog>
    </Container>
  );
}