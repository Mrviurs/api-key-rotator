/**
 * Network Layer Entry Point
 * Exports all network functionality including proxy support, retry logic, and health checking
 */

export * from './types.js';
export * from './http-client.js';
export * from './retry.js';
export * from './health-check.js';

import { HttpClient } from './http-client.js';
import { HealthChecker, FailoverManager } from './health-check.js';

/**
 * Create a configured HTTP client with proxy and retry support
 */
export function createHttpClient(options?: {
  proxy?: { protocol: 'http' | 'https'; host: string; port: number; auth?: { username: string; password: string } };
  timeout?: number;
}): HttpClient {
  return new HttpClient({
    proxy: options?.proxy,
    timeout: options?.timeout,
  });
}

/**
 * Create a health checker with custom configuration
 */
export function createHealthChecker(config?: {
  checkInterval?: number;
  failureThreshold?: number;
  successThreshold?: number;
}): HealthChecker {
  return new HealthChecker(undefined, config);
}

/**
 * Create a failover manager for managing multiple endpoints
 */
export function createFailoverManager(healthChecker?: HealthChecker): FailoverManager {
  return new FailoverManager(healthChecker);
}
