/**
 * Video Recording Activity – LAMP activity app root.
 * Renders VideoRecorder with config from dashboard message.
 * Activity settings are read from data.activity.settings (same pattern as Survey activity).
 */

import React, { useCallback } from "react";
import { Box } from "@material-ui/core";
import { VideoRecorder } from "./components/VideoRecorder";
import { submitBack } from "./utils/activitySubmit";
import { useVideoJournalStyles } from "./styles/videoJournalStyles";
import {
  getMessageParticipantId,
  type ActivityConfig,
  type ActivityMessageActivity,
  type ActivityMessageData,
} from "./types/activityTypes";

export interface AppProps {
  data?: ActivityMessageData | null;
  noBack?: boolean;
}

/**
 * Build activity config from LAMP message data.
 * Settings come from data.activity.settings (or data.settings when activity is the root).
 * Matches dashboard payload: { maxDuration, resolution, maxBitrate, frameRate, metadataCapture }.
 */
function getConfig(data: ActivityMessageData | null | undefined): ActivityConfig {
  const activity = data?.activity ?? (data as ActivityMessageActivity | undefined);
  const settings: Partial<ActivityConfig> = activity?.settings ?? {};
  return {
    participantId: data?.participantId ?? "",
    maxDuration: typeof settings.maxDuration === "number" ? settings.maxDuration : 60,
    resolution: settings.resolution ?? "720p",
    maxBitrate: settings.maxBitrate ?? "2Mbps",
    frameRate: typeof settings.frameRate === "number" ? settings.frameRate : 30,
    metadataCapture: settings.metadataCapture !== false,
    language: data?.configuration?.language ?? settings.language,
  };
}

function App({ data = null, noBack = false }: AppProps): React.ReactElement {
  const classes = useVideoJournalStyles();
  const config = getConfig(data);

  const handleBack = useCallback(() => {
    console.log("handleBack", data);
    submitBack(data?.forward ?? false);
  }, [data?.forward]);

  return (
    <Box className={classes.appRoot}>
      <VideoRecorder
        config={config}
        data={data ?? {}}
        onBack={noBack ? undefined : handleBack}
      />
    </Box>
  );
}

export default App;
