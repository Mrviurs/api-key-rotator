/**
 * Retry Mechanism with Exponential Backoff
 */

import { RetryConfig, NetworkError, NetworkErrorType } from './types.js';

/**
 * Default retry configuration
 */
export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxAttempts: 3,
  initialDelay: 1000,
  maxDelay: 10000,
  backoffMultiplier: 2,
  retryableStatusCodes: [408, 429, 500, 502, 503, 504],
  retryableErrors: [
    'ECONNRESET',
    'ECONNREFUSED',
    'ENOTFOUND',
    'ETIMEDOUT',
    'EAI_AGAIN',
  ],
};

/**
 * Calculate delay with exponential backoff
 */
export function calculateRetryDelay(
  attempt: number,
  config: RetryConfig
): number {
  const delay = Math.min(
    config.initialDelay * Math.pow(config.backoffMultiplier, attempt),
    config.maxDelay
  );
  // Add some jitter to avoid thundering herd
  return delay + Math.random() * 100;
}

/**
 * Check if status code is retryable
 */
export function isRetryableStatusCode(
  status: number,
  config: RetryConfig
): boolean {
  return config.retryableStatusCodes.includes(status);
}

/**
 * Check if error is retryable
 */
export function isRetryableError(
  error: Error,
  config: RetryConfig
): boolean {
  if (error instanceof NetworkError) {
    return [
      NetworkErrorType.CONNECTION_TIMEOUT,
      NetworkErrorType.READ_TIMEOUT,
      NetworkErrorType.CONNECTION_REFUSED,
      NetworkErrorType.DNS_FAILED,
    ].includes(error.type);
  }

  return config.retryableErrors.some((code) =>
    error.message.includes(code)
  );
}

/**
 * Sleep for specified milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute function with retry logic
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  config: Partial<RetryConfig> = {}
): Promise<T> {
  const fullConfig: RetryConfig = { ...DEFAULT_RETRY_CONFIG, ...config };
  let lastError: Error | undefined;

  for (let attempt = 0; attempt < fullConfig.maxAttempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error as Error;

      // Don't retry on the last attempt
      if (attempt >= fullConfig.maxAttempts - 1) {
        break;
      }

      // Check if error is retryable
      if (
        !isRetryableError(lastError, fullConfig) &&
        !(lastError instanceof NetworkError)
      ) {
        // For non-NetworkError, check if it has a status code
        const statusMatch = lastError.message.match(/status (\d+)/);
        if (statusMatch) {
          const status = parseInt(statusMatch[1], 10);
          if (!isRetryableStatusCode(status, fullConfig)) {
            throw lastError;
          }
        } else {
          throw lastError;
        }
      }

      // Calculate delay and wait before retry
      const delay = calculateRetryDelay(attempt, fullConfig);
      await sleep(delay);
    }
  }

  throw lastError || new Error('Retry failed with unknown error');
}

/**
 * Create a retryable async function
 */
export function createRetryable<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  config?: Partial<RetryConfig>
): T {
  return (async (...args: Parameters<T>) => {
    return withRetry((attempt) => fn(...args), config);
  }) as T;
}
