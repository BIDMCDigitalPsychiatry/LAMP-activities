/**
 * Retry logic with exponential backoff.
 * Used for chunk uploads: retry each chunk up to maxRetries times.
 */

export interface RetryOptions {
  maxRetries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 10000,
  backoffMultiplier: 2,
};

/**
 * Compute delay for attempt (0-based). Exponential backoff with jitter.
 */
function getDelayMs(attempt: number, options: Required<RetryOptions>): number {
  const exponential = options.initialDelayMs * Math.pow(options.backoffMultiplier, attempt);
  const capped = Math.min(exponential, options.maxDelayMs);
  const jitter = capped * 0.1 * (Math.random() * 2 - 1);
  return Math.round(capped + jitter);
}

/**
 * Execute an async function with retries and exponential backoff.
 * On final failure, throws the last error.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      if (attempt < opts.maxRetries) {
        const delayMs = getDelayMs(attempt, opts);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  throw lastError ?? new Error("Retry failed");
}
