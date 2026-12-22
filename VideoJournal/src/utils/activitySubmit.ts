/**
 * Submits the activity response to the LAMP dashboard via postMessage.
 * Follows standard LAMP activity event submission flow.
 */

import type { ActivityResponsePayload, LAMPActivitySubmission } from "../types/activityTypes";

export interface SubmitOptions {
  isFavorite?: boolean;
  forward?: boolean;
  done?: boolean;
}

/**
 * Submit video key and metadata as the activity response.
 * Dashboard receives this via window message and persists as activity_event.
 */
export function submitActivityResponse(
  payload: ActivityResponsePayload,
  options: SubmitOptions = {}
): void {
  const { isFavorite = false, forward = false, done = true } = options;

  const message: LAMPActivitySubmission = {
    static_data: {
      ...payload,
      ...(isFavorite && { is_favorite: true }),
    },
    timestamp: Date.now(),
    done,
    ...(forward && { forward: true }),
  };

  if (typeof parent !== "undefined" && parent.postMessage) {
    parent.postMessage(JSON.stringify(message), "*");
  } else if (typeof window !== "undefined" && window.opener?.postMessage) {
    window.opener.postMessage(JSON.stringify(message), "*");
  }
}
/**
 * Notify parent to go back (e.g. cancel / back button).
 */
export function submitBack(forward: boolean = false): void {
  const message = {
    clickBack: true,
    static_data: {},
    timestamp: Date.now(),
    ...(forward && { forward: true }),
  };
  if (typeof parent !== "undefined" && parent.postMessage) {
    parent.postMessage(JSON.stringify(message), "*");
  }
}
