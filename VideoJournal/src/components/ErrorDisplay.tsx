/**
 * Reusable error message display (Material-UI, Survey-style).
 */

import React from "react";
import { Typography } from "@material-ui/core";
import { useVideoJournalStyles } from "../styles/videoJournalStyles";

export interface ErrorDisplayProps {
  message: string;
  role?: "alert" | "status";
  /** Single visual line with ellipsis when text overflows (full text in title tooltip). */
  singleLine?: boolean;
}

export function ErrorDisplay({
  message,
  role = "alert",
  singleLine = false,
}: ErrorDisplayProps): React.ReactElement {
  const classes = useVideoJournalStyles();
  if (!message) return <></>;
  return (
    <Typography
      component="p"
      variant="body2"
      className={classes.errorText}
      role={role}
      noWrap={singleLine}
      title={singleLine ? message : undefined}
    >
      {message}
    </Typography>
  );
}
