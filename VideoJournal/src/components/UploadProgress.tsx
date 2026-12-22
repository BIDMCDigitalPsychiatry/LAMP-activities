/**
 * Upload progress with Material-UI LinearProgress (Survey-style green bar).
 */

import React from "react";
import {
  Box,
  LinearProgress,
  Typography,
  withStyles,
  createStyles,
  Theme,
} from "@material-ui/core";
import type { UploadStatus } from "../hooks/useMultipartUpload";
import { useVideoJournalStyles } from "../styles/videoJournalStyles";

const BorderLinearProgress = withStyles((theme: Theme) =>
  createStyles({
    root: {
      height: 8,
      borderRadius: 4,
    },
    colorPrimary: {
      backgroundColor: "#92E7CA",
    },
    bar: {
      borderRadius: 4,
      backgroundColor: "#2F9D7E",
    },
  })
)(LinearProgress);

export interface UploadProgressProps {
  status: UploadStatus;
  progress: number;
  totalParts: number;
  uploadedParts: number;
  error: string | null;
}

export function UploadProgress({
  status,
  progress,
  totalParts,
  uploadedParts,
  error: _error,
}: UploadProgressProps): React.ReactElement {
  const classes = useVideoJournalStyles();
  if (status === "idle" || status === "error") return <></>;

  return (
    <Box className={classes.uploadProgressRoot} role="status" aria-live="polite">
      {status === "uploading" && (
        <>
          <BorderLinearProgress variant="determinate" value={progress} />
          <Typography className={classes.uploadProgressText} component="p" variant="body2">
            Uploading… {uploadedParts}/{totalParts} parts ({progress}%)
          </Typography>
        </>
      )}
      {status === "success" && (
        <Typography className={classes.successText} component="p" variant="body2">
          Upload complete.
        </Typography>
      )}
      {status === "offline_queued" && (
        <Typography className={classes.successText} component="p" variant="body2">
          You are offline. Recording is queued for upload — stay on this screen or reopen the activity when
          you are back online.
        </Typography>
      )}
    </Box>
  );
}
