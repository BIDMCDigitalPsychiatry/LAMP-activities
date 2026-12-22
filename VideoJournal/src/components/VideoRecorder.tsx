/**
 * Main video recorder UI: camera preview, recording controls, recorded preview, upload progress.
 * Material-UI layout (Survey-style makeStyles).
 */

import React, { useCallback, useState, useRef, useEffect } from "react";
import { Box, Button, Typography } from "@material-ui/core";
import { ArrowBack } from "@material-ui/icons";
import { RecordingControls } from "./RecordingControls";
import { UploadProgress } from "./UploadProgress";
import { ErrorDisplay } from "./ErrorDisplay";
import { useVideoRecorder } from "../hooks/useVideoRecorder";
import { useMultipartUpload } from "../hooks/useMultipartUpload";
import { extractMetadata, formatMetadataForSubmission } from "../utils/metadataExtractor";
import { buildUploadInitMetadata } from "../utils/uploadInitMetadata";
import { submitActivityResponse } from "../utils/activitySubmit";
import { useVideoJournalStyles } from "../styles/videoJournalStyles";
import type { ActivityConfig, ActivityMessageData, VideoMetadata } from "../types/activityTypes";
import {
  getMessageIsFavorite,
  getMessageParticipantId,
  getMessageUploadApiBaseUrl,
  getMessageUploadAuthorization,
} from "../types/activityTypes";
import type { CreateSessionParams } from "../services/uploadSessionService";

export interface VideoRecorderProps {
  config: ActivityConfig;
  data: ActivityMessageData;
  onBack?: () => void;
}

export function VideoRecorder({ config, data, onBack }: VideoRecorderProps): React.ReactElement {
  const classes = useVideoJournalStyles();
  const participantId = getMessageParticipantId(data);
  const uploadApiBaseUrl = getMessageUploadApiBaseUrl(data);
  const uploadAuthorization = getMessageUploadAuthorization(data);
  const isFavorite = getMessageIsFavorite(data);
  const captureMetadata = config.metadataCapture !== false;
  const maxDuration = Math.max(1, config.maxDurationInSec ?? 60);

  const recorder = useVideoRecorder(config);
  const upload = useMultipartUpload();

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  /** Once user has a completed clip, primary button reads "Record again" until page reload. */
  const [hasCompletedRecording, setHasCompletedRecording] = useState(false);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (recorder.recordedBlob) {
      setHasCompletedRecording(true);
    }
  }, [recorder.recordedBlob]);

  useEffect(() => {
    const el = previewVideoRef.current;
    if (!el) return;
    if (recorder.recording && recorder.stream) {
      el.srcObject = recorder.stream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [recorder.recording, recorder.stream]);

  /** Clears upload error state and prior clip, then starts recording — hides Retry upload immediately. */
  const handleRecordAgainOrStart = useCallback(async () => {
    upload.reset();
    setSubmitError(null);
    if (recorder.recordedBlob) {
      recorder.clearRecording();
    }
    await recorder.startRecording();
  }, [upload, recorder]);

  const handleUploadAndSubmit = useCallback(async () => {
    const blob = recorder.recordedBlob;
    if (!blob) return;

    setSubmitting(true);
    setSubmitError(null);

    const fileName = `video-${Date.now()}.webm`;
    const contentType = blob.type || "video/webm";

    let extracted: VideoMetadata | null = null;
    if (captureMetadata) {
      extracted = await extractMetadata(blob);
    }

    const sessionParams: CreateSessionParams = {
      participantId,
      uploadApiBaseUrl,
      authorization: uploadAuthorization,
      recordingDurationSeconds: recorder.durationSeconds,
      metadata: buildUploadInitMetadata({
        config,
        contentType,
        fileSizeBytes: blob.size,
        extracted,
        recorderDurationSeconds: recorder.durationSeconds,
      }),
    };

    try {
      const file = new File([blob], fileName, { type: contentType });
      const result = await upload.upload(file, sessionParams);

      const metadata =
        captureMetadata && extracted
          ? formatMetadataForSubmission(extracted)
          : {
              duration: "0",
              resolution: "unknown",
              fileSize: String(blob.size),
              timestamp: String(Date.now()),
            };

      if (result.ok === false) {
        setSubmitError(result.error || "Upload failed. Please try again.");
        setSubmitting(false);
        return;
      }

      if (result.mode === "offline_queued") {
        console.log(
          "[VideoJournal][VideoRecorder] offline_queued — submitting activity with pending key",
          result.queueId,
        );
        submitActivityResponse(
          {
            videoKey: `offline_pending:${result.queueId}`,
            metadata: {
              ...metadata,
              offlineQueued: "true",
              offlineQueueId: result.queueId,
            },
          },
          {
            isFavorite,
            forward: data?.forward ?? false,
            done: true,
          },
        );
        setSubmitting(false);
        return;
      }

      const objectKey = result.objectKey;
      console.log("[VideoJournal][VideoRecorder] uploaded — submitting activity", objectKey);

      submitActivityResponse(
        {
          videoKey: objectKey,
          metadata,
        },
        {
          isFavorite,
          forward: data?.forward ?? false,
          done: true,
        },
      );
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Submit failed");
    } finally {
      setSubmitting(false);
    }
  }, [
    recorder.recordedBlob,
    captureMetadata,
    config,
    isFavorite,
    data?.forward,
    participantId,
    uploadApiBaseUrl,
    data?.activity?.id,
    uploadAuthorization,
    recorder.durationSeconds,
    upload,
  ]);

  const handleRetryUpload = useCallback(() => {
    upload.reset();
    if (recorder.recordedBlob) {
      handleUploadAndSubmit();
    }
  }, [upload, recorder.recordedBlob, handleUploadAndSubmit]);

  const uploadErrorMessage = upload.status === "error" ? upload.error || "Upload failed. Please try again." : null;

  const combinedErrorMessage = [
    recorder.permissionDenied && "Camera access was denied. Please allow camera and refresh.",
    recorder.error,
    submitError,
    uploadErrorMessage,
  ]
    .filter((m): m is string => Boolean(m && String(m).trim()))
    .join(" · ");

  return (
    <>
      <Box className={classes.header}>
        {onBack && (
          <Button
            type="button"
            size="large"
            className={classes.backButton}
            startIcon={<ArrowBack />}
            onClick={onBack}
          />
        )}
        <Typography component="h1" variant="h5" className={classes.title}>
          Video Recording
        </Typography>
      </Box>
      <Box className={classes.errorsTop}>
        {combinedErrorMessage ? <ErrorDisplay message={combinedErrorMessage} singleLine /> : null}
        <UploadProgress
          status={upload.status}
          progress={upload.progress}
          totalParts={upload.totalParts}
          uploadedParts={upload.uploadedParts}
          error={upload.error}
        />
      </Box>

      <Box className={classes.root}>
        <Box className={classes.previewArea}>
          {recorder.recording && recorder.stream && (
            <video ref={previewVideoRef} autoPlay muted playsInline className={classes.video} />
          )}
          {!recorder.recording && recorder.previewUrl && (
            <video src={recorder.previewUrl} controls={false} className={classes.video} />
          )}
          {!recorder.recording && !recorder.previewUrl && (
            <Typography className={classes.previewPlaceholder} component="div" variant="body2">
              Camera preview will appear here
            </Typography>
          )}
        </Box>

        <RecordingControls
          recording={recorder.recording}
          disabled={upload.status === "uploading" || submitting}
          maxDurationReached={recorder.maxDurationReached}
          durationSeconds={recorder.durationSeconds}
          maxDuration={maxDuration}
          useRecordAgainLabel={hasCompletedRecording}
          onStart={handleRecordAgainOrStart}
          onStop={recorder.stopRecording}
        />

        {recorder.recordedBlob && !recorder.recording && (
          <Box className={classes.recordedActions}>
            {upload.status === "idle" && (
              <Button
                type="button"
                variant="contained"
                className={`${classes.actionButton} ${classes.primaryContained}`}
                onClick={handleUploadAndSubmit}
                disabled={submitting}
              >
                {submitting ? "Submitting…" : "Upload and submit"}
              </Button>
            )}
            {upload.status === "error" && (
              <Button type="button" variant="outlined" className={classes.actionButton} onClick={handleRetryUpload}>
                Retry upload
              </Button>
            )}
          </Box>
        )}
      </Box>
    </>
  );
}


