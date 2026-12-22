/**
 * Start/stop recording — Material-UI buttons (Survey-style spacing).
 */

import React from "react";
import { Box, Button, Typography } from "@material-ui/core";
import { useVideoJournalStyles } from "../styles/videoJournalStyles";
import { FiberManualRecord } from "@material-ui/icons";
import { StopRounded } from "@material-ui/icons";
export interface RecordingControlsProps {
  recording: boolean;
  disabled: boolean;
  maxDurationReached: boolean;
  durationSeconds: number;
  maxDuration: number;
  /** After user has finished at least one clip this session, label becomes "Record again". */
  useRecordAgainLabel: boolean;
  onStart: () => void;
  onStop: () => void;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function RecordingControls({
  recording,
  disabled,
  maxDurationReached,
  durationSeconds,
  maxDuration,
  useRecordAgainLabel,
  onStart,
  onStop,
}: RecordingControlsProps): React.ReactElement {
  const classes = useVideoJournalStyles();
  const startLabel = useRecordAgainLabel ? "Record again" : "Start recording";

  return (
    <Box className={classes.recordingRow}>
      {!recording ? (
        <Button
          type="button"
          variant="contained"
          className={classes.recordStart}
          onClick={onStart}
          disabled={disabled}
          aria-label={startLabel}
        >
          <span className="icon">
            <FiberManualRecord />
          </span>
          {startLabel}
        </Button>
      ) : (
        <>
          <Typography className={classes.timer} component="span" variant="body1">
            {formatTime(durationSeconds)} / {formatTime(maxDuration)}
          </Typography>
          <Button
            type="button"
            variant="contained"
            className={classes.recordStop}
            onClick={onStop}
            disabled={maxDurationReached}
            aria-label="Stop recording"
          >
            <span className="icon">
              <StopRounded />
            </span>
            Stop recording
          </Button>
        </>
      )}
    </Box>
  );
}
