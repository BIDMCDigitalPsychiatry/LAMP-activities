/**
 * CRA/Webpack inlines `process.env.REACT_APP_*` only when accessed as a direct member
 * (e.g. `process.env.REACT_APP_UPLOAD_API_URL`). Do not use `process.env?.REACT_APP_*` — it may not be replaced.
 */

function trimBaseUrl(v: string): string {
  const t = v.trim();
  return t.replace(/\/$/, "");
}

/** Upload API origin from `.env` at VideoJournal build time, or "" if unset. */
export function getUploadApiUrlFromEnv(): string {
  const v = process.env.REACT_APP_UPLOAD_API_URL;
  if (typeof v !== "string" || !v.trim()) return "";
  return trimBaseUrl(v);
}

/** Raw Basic credential from `.env` (base64 or full `Basic …`), or "" if unset. */
export function getUploadAuthCredentialFromEnv(): string {
  const v = process.env.REACT_APP_UPLOAD_AUTH_HEADER;
  if (typeof v !== "string" || !v.trim()) return "";
  return v.trim();
}
