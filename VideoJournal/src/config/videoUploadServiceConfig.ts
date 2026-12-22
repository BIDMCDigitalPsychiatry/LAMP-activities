/**
 * Optional runtime config set by the host (e.g. mindLAMP dashboard) before loading the activity:
 *
 *   globalThis.VIDEO_UPLOAD_SERVICE_CONFIG = {
 *     base: "https://video.dev.lamp.digital",
 *     authorization: "<Basic credentials — raw base64 or full `Basic …` string>"
 *   };
 *
 * Takes precedence over REACT_APP_UPLOAD_API_URL / REACT_APP_UPLOAD_AUTH_HEADER when present.
 */

export interface VideoUploadServiceConfig {
  /** Upload API origin (no trailing slash required). */
  base?: string;
  /** Same semantics as CreateSessionParams.authorization / REACT_APP_UPLOAD_AUTH_HEADER. */
  authorization?: string;
}

function readConfig(): VideoUploadServiceConfig | undefined {
  if (typeof globalThis === "undefined") return undefined;
  const g = globalThis as unknown as { VIDEO_UPLOAD_SERVICE_CONFIG?: VideoUploadServiceConfig };
  const cfg = g.VIDEO_UPLOAD_SERVICE_CONFIG;
  if (!cfg || typeof cfg !== "object") return undefined;
  return cfg;
}

/** Resolved API origin for participant/.../video/upload/* routes, or "" for same-origin relative paths. */
export function getVideoUploadConfigBaseUrl(): string {
  const raw = readConfig()?.base?.trim();
  if (raw) {
    return raw.replace(/\/$/, "");
  }
  return "";
}

/** Raw authorization value for upload API (optional Basic prefix added in buildUploadAuthHeaders). */
export function getVideoUploadConfigAuthorization(): string {
  return readConfig()?.authorization?.trim() ?? "";
}
