import "./index.css";
import * as React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import i18n from "./i18n";
import { isFirstConfig } from "./messages";

let root: ReturnType<typeof createRoot> | null = null;

// Start once the dashboard sends the activity settings.
window.addEventListener("message", (e: MessageEvent) => {
  if (!isFirstConfig(e, root !== null)) return;
  const rootElement = document.getElementById("root");
  if (!rootElement) return;
  // Set the language before the first render, so there's no flash of English.
  i18n.changeLanguage(e.data.configuration.language ?? "en-US");
  root = createRoot(rootElement);
  root.render(<App data={e.data} />);
});
