export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  signal?: AbortSignal;
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
}

function isAbort(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (typeof err === "object" &&
      err !== null &&
      "name" in err &&
      (err as { name?: string }).name === "AbortError")
  );
}

export function isRetryableHttpStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

export async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function extractRetryAfterMs(err: unknown): number | null {
  if (typeof err === "object" && err !== null && "retryAfterSec" in err) {
    const secs = Number((err as { retryAfterSec?: number }).retryAfterSec);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(25000, Math.max(1500, Math.ceil(secs * 1000)));
    }
  }
  return null;
}

/**
 * Exponential backoff with jitter that respects server Retry-After hints.
 * Default maxAttempts=2 prevents multiplying server-side retries into a 429 storm.
 */
export async function withExponentialBackoff<T>(
  fn: (attempt: number) => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 2);
  const baseDelayMs = options.baseDelayMs ?? 1200;
  const maxDelayMs = options.maxDelayMs ?? 15000;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (options.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (isAbort(err) || options.signal?.aborted || attempt === maxAttempts) {
        throw err;
      }
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: number }).status)
          : 0;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable =
        isRetryableHttpStatus(status) ||
        /\b(429|rate limit|temporarily busy|resource_exhausted|timeout|network|temporarily|econnreset)\b/i.test(
          msg
        );

      if (!retryable) {
        throw err;
      }

      const hintedMs = extractRetryAfterMs(err);
      const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
      const jitter = Math.round(Math.random() * 0.25 * exp);
      const delayMs = hintedMs ?? exp + jitter;
      options.onRetry?.(attempt, delayMs, err);
      await sleepWithAbort(delayMs, options.signal);
    }
  }
  throw lastError;
}

export async function fetchJsonWithRetry<T = unknown>(
  url: string,
  init: RequestInit & { retry?: RetryOptions } = {}
): Promise<T> {
  const { retry, ...fetchInit } = init;
  return withExponentialBackoff(
    async () => {
      const resp = await fetch(url, fetchInit);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const err = new Error(
          (data as { error?: string }).error || `Request failed (${resp.status})`
        ) as Error & {
          status?: number;
          retryAfterSec?: number;
        };
        err.status = resp.status;
        const headerRetry = Number(resp.headers.get("retry-after"));
        const bodyRetry = Number((data as { retryAfterSec?: number }).retryAfterSec);
        if (Number.isFinite(bodyRetry) && bodyRetry > 0) {
          err.retryAfterSec = bodyRetry;
        } else if (Number.isFinite(headerRetry) && headerRetry > 0) {
          err.retryAfterSec = headerRetry;
        }
        throw err;
      }
      return data as T;
    },
    { signal: fetchInit.signal ?? undefined, ...retry }
  );
}
