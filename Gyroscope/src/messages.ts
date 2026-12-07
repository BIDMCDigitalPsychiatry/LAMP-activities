// Only the dashboard's first settings message starts the activity. Later
// messages, or ones from other windows, are ignored, so a running session
// can't be reconfigured.
export function isFirstConfig(e: MessageEvent, started: boolean): boolean {
  return (
    !started &&
    e.source === window.parent &&
    !!e.data &&
    typeof e.data === "object" &&
    !!e.data.configuration
  );
}
