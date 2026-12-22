/**
 * Entry point for Video Recording Activity.
 * Listens for message from LAMP dashboard (same pattern as Survey activity).
 *
 * Embedded builds inline the bundle in <head>; #root is later in <body>.
 * Mount only after DOMContentLoaded so getElementById("root") succeeds.
 */

import React from "react";
import { createRoot, type Root } from "react-dom/client";
import App from "./App";
import "./index.css";
import { getMessageParticipantId, type ActivityMessageData } from "./types/activityTypes";

function init(): void {
  const rootEl = document.getElementById("root");
  if (!rootEl) {
    console.error("[VideoJournal] Root element not found");
    return;
  }

  const root: Root = createRoot(rootEl);

  const onMessage = (e: MessageEvent): void => {
    try {
      const payload =
        typeof e.data === "string" ? (JSON.parse(e.data) as ActivityMessageData) : (e.data as ActivityMessageData);
      const noBack = payload?.noBack ?? false;
            console.log("onMessage", payload);
      root.render(
        <React.StrictMode>
          <App data={payload} noBack={noBack} />
        </React.StrictMode>
      );
    } catch {
      root.render(
        <React.StrictMode>
          <App data={null} />
        </React.StrictMode>
      );
    }
  };

  if (window.addEventListener) {
    window.addEventListener("message", onMessage, false);
  } else {
    (window as Window & { attachEvent?: (type: string, fn: (ev: MessageEvent) => void) => void }).attachEvent?.(
      "onmessage",
      onMessage
    );
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
