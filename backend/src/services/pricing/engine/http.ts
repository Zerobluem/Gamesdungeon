import axios from 'axios';

export interface HttpGetConfig {
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
  timeout?: number;
}

export type HttpGet = (url: string, config?: HttpGetConfig) => Promise<{ data: unknown }>;
export type HttpPost = (
  url: string,
  body: unknown,
  config?: HttpGetConfig
) => Promise<{ data: unknown }>;

export const axiosGet: HttpGet = (url, config) => axios.get(url, config);
export const axiosPost: HttpPost = (url, body, config) => axios.post(url, body, config);

export function describeHttpError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    if (status === 429) return 'rate limited (HTTP 429)';
    if (status) return `HTTP ${status}: ${err.message}`;
    return err.code ? `${err.code}: ${err.message}` : err.message;
  }
  return err instanceof Error ? err.message : String(err);
}

/** Retries transient provider failures with exponential backoff. */
export async function withProviderRetry<T>(
  fn: () => Promise<T>,
  options: { retries?: number; baseDelayMs?: number; onRetry?: (attempt: number, err: unknown) => void } = {}
): Promise<T> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 400;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      const retryable = status === undefined || status === 429 || status >= 500;
      if (!retryable || attempt === retries) break;
      options.onRetry?.(attempt + 1, err);
      const retryAfter = axios.isAxiosError(err)
        ? Number(err.response?.headers?.['retry-after'] ?? 0)
        : 0;
      const delay = retryAfter > 0 ? retryAfter * 1000 : baseDelayMs * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}
