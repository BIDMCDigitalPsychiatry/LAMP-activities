/**
 * @file   index.tsx
 * @brief  Intial component for the react app
 * @date   Feb , 2020
 * @author ZCO Engineer
 * @copyright (c) 2020, ZCO
 */
import "bootstrap/dist/css/bootstrap.min.css";
import * as React from "react";
import { createRoot } from "react-dom/client";
import Instructions from "./containers/Instructions";
import "material-icons";

let root: ReturnType<typeof createRoot> | null = null;

// Render once the dashboard sends the activity settings.
window.addEventListener(
  "message",
  (e: any) => {
    if (!e.data || typeof e.data !== "object" || !e.data.configuration) return;
    if (!root) {
      const rootElement = document.getElementById("root");
      if (rootElement) {
        root = createRoot(rootElement);
      }
    }
    if (root) {
      root.render(<Instructions data={e.data} />);
    }
  },
  false
);
