/**
 * Health Check Module
 */

import { HttpClient } from './http-client.js';
import { HealthCheckResult, FailoverConfig, NetworkError } from './types.js';

/**
 * Default health check configuration
 */
const DEFAULT_FAILOVER_CONFIG: FailoverConfig = {
  enabled: true,
  checkInterval: 60000, // 1 minute
  failureThreshold: 3,
  successThreshold: 2,
};

/**
 * Health check status
 */
enum HealthStatus {
  HEALTHY = 'healthy',
  UNHEALTHY = 'unhealthy',
  DEGRADED = 'degraded',
}

/**
 * Health check entry for an endpoint
 */
interface HealthEntry {
  url: string;
  status: HealthStatus;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  lastCheck: Date;
  lastSuccess?: Date;
  lastFailure?: Date;
  averageLatency: number;
  totalChecks: number;
  failedChecks: number;
}

/**
 * Health checker class
 */
export class HealthChecker {
  private httpClient: HttpClient;
  private healthEntries: Map<string, HealthEntry>;
  private failoverConfig: FailoverConfig;
  private checkIntervals: Map<string, NodeJS.Timeout>;

  constructor(
    httpClient?: HttpClient,
    failoverConfig?: Partial<FailoverConfig>
  ) {
    this.httpClient = httpClient || new HttpClient();
    this.healthEntries = new Map();
    this.failoverConfig = { ...DEFAULT_FAILOVER_CONFIG, ...failoverConfig };
    this.checkIntervals = new Map();
  }

  /**
   * Check health of a single endpoint
   */
  async checkHealth(url: string, timeout = 5000): Promise<HealthCheckResult> {
    const startTime = Date.now();

    try {
      const response = await this.httpClient.get(url, {
        timeout: { request: timeout },
        retry: { maxAttempts: 1, initialDelay: 0, maxDelay: 0, backoffMultiplier: 1, retryableStatusCodes: [], retryableErrors: [] },
      });

      const latency = Date.now() - startTime;

      if (response.status >= 200 && response.status < 300) {
        this.updateHealthEntry(url, true, latency);
        return {
          healthy: true,
          latency,
          timestamp: new Date(),
        };
      }

      this.updateHealthEntry(url, false, latency);
      return {
        healthy: false,
        latency,
        error: `HTTP ${response.status}`,
        timestamp: new Date(),
      };
    } catch (error) {
      const latency = Date.now() - startTime;
      this.updateHealthEntry(url, false, latency);

      return {
        healthy: false,
        latency,
        error: error instanceof Error ? error.message : String(error),
        timestamp: new Date(),
      };
    }
  }

  /**
   * Check health of multiple endpoints
   */
  async checkMultipleHealth(urls: string[]): Promise<Map<string, HealthCheckResult>> {
    const results = new Map<string, HealthCheckResult>();

    await Promise.all(
      urls.map(async (url) => {
        results.set(url, await this.checkHealth(url));
      })
    );

    return results;
  }

  /**
   * Update health entry for an endpoint
   */
  private updateHealthEntry(url: string, success: boolean, latency: number): void {
    const entry = this.healthEntries.get(url) || {
      url,
      status: HealthStatus.UNHEALTHY,
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      lastCheck: new Date(),
      averageLatency: 0,
      totalChecks: 0,
      failedChecks: 0,
    };

    entry.lastCheck = new Date();
    entry.totalChecks++;

    if (success) {
      entry.consecutiveSuccesses++;
      entry.consecutiveFailures = 0;
      entry.lastSuccess = new Date();

      // Update average latency
      entry.averageLatency =
        (entry.averageLatency * (entry.totalChecks - 1) + latency) / entry.totalChecks;

      // Check if endpoint is now healthy
      if (
        entry.status !== HealthStatus.HEALTHY &&
        entry.consecutiveSuccesses >= this.failoverConfig.successThreshold
      ) {
        entry.status = HealthStatus.HEALTHY;
      }
    } else {
      entry.consecutiveFailures++;
      entry.consecutiveSuccesses = 0;
      entry.failedChecks++;
      entry.lastFailure = new Date();

      // Check if endpoint is now unhealthy
      if (
        entry.status === HealthStatus.HEALTHY &&
        entry.consecutiveFailures >= this.failoverConfig.failureThreshold
      ) {
        entry.status = HealthStatus.UNHEALTHY;
      }
    }

    this.healthEntries.set(url, entry);
  }

  /**
   * Get health status of an endpoint
   */
  getHealthStatus(url: string): HealthEntry | undefined {
    return this.healthEntries.get(url);
  }

  /**
   * Check if endpoint is healthy
   */
  isHealthy(url: string): boolean {
    const entry = this.healthEntries.get(url);
    return entry?.status === HealthStatus.HEALTHY;
  }

  /**
   * Get all health entries
   */
  getAllHealthEntries(): Map<string, HealthEntry> {
    return new Map(this.healthEntries);
  }

  /**
   * Start periodic health checks for an endpoint
   */
  startPeriodicCheck(url: string, interval?: number): void {
    this.stopPeriodicCheck(url);

    const checkInterval = interval || this.failoverConfig.checkInterval;

    const timeoutId = setInterval(async () => {
      await this.checkHealth(url);
    }, checkInterval);

    this.checkIntervals.set(url, timeoutId);
  }

  /**
   * Stop periodic health checks for an endpoint
   */
  stopPeriodicCheck(url: string): void {
    const intervalId = this.checkIntervals.get(url);
    if (intervalId) {
      clearInterval(intervalId);
      this.checkIntervals.delete(url);
    }
  }

  /**
   * Stop all periodic health checks
   */
  stopAllPeriodicChecks(): void {
    this.checkIntervals.forEach((intervalId) => clearInterval(intervalId));
    this.checkIntervals.clear();
  }

  /**
   * Get health summary
   */
  getSummary(): {
    total: number;
    healthy: number;
    unhealthy: number;
    degraded: number;
  } {
    const entries = Array.from(this.healthEntries.values());

    return {
      total: entries.length,
      healthy: entries.filter((e) => e.status === HealthStatus.HEALTHY).length,
      unhealthy: entries.filter((e) => e.status === HealthStatus.UNHEALTHY).length,
      degraded: entries.filter((e) => e.status === HealthStatus.DEGRADED).length,
    };
  }

  /**
   * Clear all health entries
   */
  clear(): void {
    this.stopAllPeriodicChecks();
    this.healthEntries.clear();
  }
}

/**
 * Failover manager for handling endpoint switching
 */
export class FailoverManager {
  private healthChecker: HealthChecker;
  private endpoints: Map<string, string[]>; // service -> urls
  private currentEndpoints: Map<string, string>; // service -> current url

  constructor(healthChecker?: HealthChecker) {
    this.healthChecker = healthChecker || new HealthChecker();
    this.endpoints = new Map();
    this.currentEndpoints = new Map();
  }

  /**
   * Register a service with multiple endpoints
   */
  registerService(serviceName: string, endpoints: string[]): void {
    this.endpoints.set(serviceName, endpoints);

    // Set initial endpoint
    if (!this.currentEndpoints.has(serviceName) && endpoints.length > 0) {
      this.currentEndpoints.set(serviceName, endpoints[0]);
    }
  }

  /**
   * Get current endpoint for a service
   */
  getCurrentEndpoint(serviceName: string): string | undefined {
    return this.currentEndpoints.get(serviceName);
  }

  /**
   * Get healthy endpoint for a service
   */
  async getHealthyEndpoint(serviceName: string): Promise<string | undefined> {
    const endpoints = this.endpoints.get(serviceName);
    if (!endpoints || endpoints.length === 0) {
      return undefined;
    }

    // Check if current endpoint is healthy
    const current = this.currentEndpoints.get(serviceName);
    if (current && this.healthChecker.isHealthy(current)) {
      return current;
    }

    // Find a healthy endpoint
    for (const endpoint of endpoints) {
      const result = await this.healthChecker.checkHealth(endpoint);
      if (result.healthy) {
        this.currentEndpoints.set(serviceName, endpoint);
        return endpoint;
      }
    }

    // No healthy endpoint found, return current anyway
    return this.currentEndpoints.get(serviceName);
  }

  /**
   * Perform failover for a service
   */
  async failover(serviceName: string): Promise<string | undefined> {
    const endpoints = this.endpoints.get(serviceName);
    if (!endpoints || endpoints.length === 0) {
      return undefined;
    }

    const current = this.currentEndpoints.get(serviceName);

    // Find a different healthy endpoint
    for (const endpoint of endpoints) {
      if (endpoint !== current) {
        const result = await this.healthChecker.checkHealth(endpoint);
        if (result.healthy) {
          this.currentEndpoints.set(serviceName, endpoint);
          return endpoint;
        }
      }
    }

    // No healthy alternative found
    return current;
  }

  /**
   * Start health monitoring for a service
   */
  startMonitoring(serviceName: string, interval?: number): void {
    const endpoints = this.endpoints.get(serviceName);
    if (!endpoints) {
      return;
    }

    endpoints.forEach((endpoint) => {
      this.healthChecker.startPeriodicCheck(endpoint, interval);
    });
  }

  /**
   * Stop health monitoring for a service
   */
  stopMonitoring(serviceName: string): void {
    const endpoints = this.endpoints.get(serviceName);
    if (!endpoints) {
      return;
    }

    endpoints.forEach((endpoint) => {
      this.healthChecker.stopPeriodicCheck(endpoint);
    });
  }

  /**
   * Get health checker instance
   */
  getHealthChecker(): HealthChecker {
    return this.healthChecker;
  }
}
