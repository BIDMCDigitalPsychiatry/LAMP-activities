/**
 * Material-UI makeStyles for Video Journal — aligned with Survey activity palette (#2F9D7E, spacing).
 */

import { makeStyles, createStyles, Theme } from "@material-ui/core/styles";

export const useVideoJournalStyles = makeStyles((theme: Theme) =>
  createStyles({
    appRoot: {
      minHeight: "100vh",
      backgroundColor: "#fafafa",
    },
    errorsTop: {
      maxWidth: 720,
      margin: "0 auto",
      padding: theme.spacing(0, 2),
      paddingTop: theme.spacing(2),
      minHeight: theme.spacing(3),
      "& p": {
        margin: 0,
      },
    },
    root: {
      maxWidth: 720,
      margin: "0 auto",
      padding: theme.spacing(2),
    },
    header: {
      background: "#359FFE",
      padding: theme.spacing(2.5),
      marginBottom: theme.spacing(3),
    },
    backButton: {
      textTransform: "none",
      color: "#fff",
      position: "absolute",
      padding: 0,
      "& svg": {
        fontSize: "30px !important",
      },
    },
    title: {
      fontSize: "1.35rem",
      fontWeight: 600,
      margin: theme.spacing(0),
      color: "#fff",
      textAlign: "center",
    },
    previewArea: {
      position: "relative",
      backgroundColor: "#1a1a1a",
      borderRadius: theme.shape.borderRadius,
      overflow: "hidden",
      aspectRatio: "16/9",
      marginBottom: theme.spacing(2),
    },
    video: {
      width: "100%",
      height: "100%",
      objectFit: "contain",
      display: "block",
    },
    previewPlaceholder: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "#888888",
      padding: theme.spacing(2),
      textAlign: "center",
    },
    recordedActions: {
      display: "flex",
      gap: theme.spacing(1),
      justifyContent: "center",
    },
    actionButton: {
      padding: "6px 16px",
      borderRadius: 24,
      color: "#333",
      background: "#fff",
      fontWeight: 600,
      textTransform: "capitalize",
    },
    primaryContained: {
      border: "#359FFE solid 2px",
      borderRadius: 24,
      color: "#000",
      background: "#fff",
      fontWeight: 600,
      textTransform: "capitalize",
      "&:hover": {
        backgroundColor: "#359FFE",
        color: "#fff",
      },
    },
    recordingRow: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: theme.spacing(2),
      marginBottom: theme.spacing(4),
      marginTop: theme.spacing(4),
      flexWrap: "wrap",
    },
    timer: {
      color: "#333333",
      fontWeight: 600,
    },
    recordStart: {
      border: "#c62828 solid 2px",
      borderRadius: 24,
      color: "#000",
      background: "#fff",
      fontWeight: 600,
      paddingLeft: 8,
      "& .icon": {
        color: "#b71c1c",
        display: "flex",
        marginRight: 4,
      },
      "&:hover": {
        backgroundColor: "#b71c1c",
        color: "#fff",
        "& .icon": {
          color: "#fff",
        },
      },
      textTransform: "none",
    },
    recordStop: {
      border: "#c62828 solid 2px",
      borderRadius: 24,
      color: "#000",
      background: "#fff",
      fontWeight: 600,
      textTransform: "none",
      paddingLeft: 8,
      "& .icon": {
        color: "#b71c1c",
        display: "flex",
        marginRight: 4,
      },
      "&:hover": {
        backgroundColor: "#b71c1c",
        color: "#fff",
        "& .icon": {
          color: "#fff",
        },
      },
    },
    uploadProgressRoot: {
      marginTop: theme.spacing(1),
      marginBottom: theme.spacing(0),
      textAlign: "center",
    },
    uploadProgressText: {
      marginTop: theme.spacing(1),
      marginBottom: 0,
      ...theme.typography.body2,
      color: "#555555",
    },
    successText: {
      color: "#2F9D7E",
      marginTop: theme.spacing(1),
      marginBottom: 0,
      fontWeight: 500,
      textAlign: "left",
      padding: 8,
      backgroundColor: "#dbfbf2",
      border: "#2F9D7E solid 1px",
      borderRadius: 6,
      fontSize: 14,
    },
    errorText: {
      color: theme.palette.error.main,
      margin: theme.spacing(1, 0),
      padding: 8,
      backgroundColor: "#ffd7d7",
      border: "#e10000 solid 1px",
      borderRadius: 6,
      fontSize: 14,
    },
  }),
);
