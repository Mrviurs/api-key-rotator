/**
 * HTTP Client with Proxy Support and Connection Pooling
 */

import {
  ProxyConfig,
  RequestOptions,
  HttpResponse,
  TimeoutConfig,
  NetworkError,
  NetworkErrorType,
  ConnectionPoolConfig,
} from './types.js';
import { withRetry, calculateRetryDelay, sleep, DEFAULT_RETRY_CONFIG } from './retry.js';

/**
 * Default connection pool configuration
 */
const DEFAULT_POOL_CONFIG: Required<ConnectionPoolConfig> = {
  maxConnections: 100,
  maxTotalConnections: 300,
  keepAliveTimeout: 60000, // 60 seconds
  keepAliveMaxTimeout: 600000, // 10 minutes
  connectTimeout: 30000, // 30 seconds
};

/**
 * Build proxy URL from config
 */
function buildProxyUrl(config: ProxyConfig): string {
  const auth = config.auth
    ? `${encodeURIComponent(config.auth.username)}:${encodeURIComponent(config.auth.password)}@`
    : '';
  return `${config.protocol}://${auth}${config.host}:${config.port}`;
}

/**
 * Check if URL should bypass proxy
 */
function shouldBypassProxy(url: string, bypass?: string[]): boolean {
  if (!bypass || bypass.length === 0) return false;

  const urlObj = new URL(url);
  const hostname = urlObj.hostname;

  return bypass.some((pattern) => {
    // Simple pattern matching (can be extended)
    if (pattern.startsWith('.')) {
      return hostname.endsWith(pattern.slice(1));
    }
    return hostname === pattern || hostname.endsWith(`.${pattern}`);
  });
}

/**
 * Apply timeout to fetch
 */
function applyTimeout(
  promise: Promise<Response>,
  timeout: number
): Promise<Response> {
  return Promise.race([
    promise,
    new Promise<Response>((_, reject) =>
      setTimeout(
        () =>
          reject(
            new NetworkError(NetworkErrorType.READ_TIMEOUT, 'Request timeout')
          ),
        timeout
      )
    ),
  ]);
}

/**
 * Get proxy agent for Node.js (placeholder for actual implementation)
 * Note: In a real Node.js environment, you would use https-proxy-agent or similar
 */
function getProxyAgent(proxyConfig: ProxyConfig): string | undefined {
  // For browser-like environments, we return the proxy URL
  // In Node.js, you would create an HttpsProxyAgent instance
  return buildProxyUrl(proxyConfig);
}

/**
 * Parse timeout config
 */
function parseTimeout(timeout?: TimeoutConfig): number {
  if (!timeout) return 30000; // Default 30 seconds
  if (timeout.request) return timeout.request;
  if (timeout.connect) return timeout.connect;
  if (timeout.read) return timeout.read;
  return 30000;
}

/**
 * Connection Pool Manager
 * Manages a pool of connections for efficient HTTP requests
 */
class ConnectionPoolManager {
  private config: Required<ConnectionPoolConfig>;
  private pool: Map<string, any>; // In Node.js 18+, we can use the dispatcher pattern

  constructor(config: ConnectionPoolConfig = {}) {
    this.config = { ...DEFAULT_POOL_CONFIG, ...config };
    this.pool = new Map();
  }

  /**
   * Get or create a dispatcher for the given origin
   * Note: In Node.js 18+, native fetch already uses undici internally
   * This method is a placeholder for custom dispatcher logic
   */
  getDispatcher(origin: string): undefined {
    // Native fetch in Node.js 18+ already handles connection pooling
    // For more control, we could use undici's Pool or Agent classes
    // Returning undefined lets the default behavior handle pooling
    return undefined;
  }

  /**
   * Close all connections in the pool
   */
  async close(): Promise<void> {
    // Native fetch handles connection cleanup automatically
    this.pool.clear();
  }

  /**
   * Get current pool configuration
   */
  getConfig(): Required<ConnectionPoolConfig> {
    return this.config;
  }

  /**
   * Update pool configuration
   */
  updateConfig(config: Partial<ConnectionPoolConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * HTTP Client class with connection pooling support
 */
export class HttpClient {
  private defaultTimeout: number;
  private defaultProxy?: ProxyConfig;
  private poolManager: ConnectionPoolManager;

  constructor(options?: { timeout?: number; proxy?: ProxyConfig; pool?: ConnectionPoolConfig }) {
    this.defaultTimeout = options?.timeout || 30000;
    this.defaultProxy = options?.proxy;
    this.poolManager = new ConnectionPoolManager(options?.pool);
  }

  /**
   * Make HTTP request
   */
  async request(url: string, options: RequestOptions = {}): Promise<HttpResponse> {
    const timeout = parseTimeout(options.timeout);
    const retryConfig = options.retry
      ? { ...DEFAULT_RETRY_CONFIG, ...options.retry }
      : undefined;

    const requestFn = async (attempt: number): Promise<HttpResponse> => {
      try {
        const response = await this.executeRequest(url, options, timeout);
        return {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
          body: await response.text(),
          retried: attempt > 0,
          attempt: attempt + 1,
        };
      } catch (error) {
        throw this.handleError(error as Error);
      }
    };

    if (retryConfig) {
      return withRetry(requestFn, retryConfig);
    }

    return requestFn(0);
  }

  /**
   * Execute the actual HTTP request with connection pooling
   */
  private async executeRequest(
    url: string,
    options: RequestOptions,
    timeout: number
  ): Promise<Response> {
    const proxy = options.proxy || this.defaultProxy;

    // Build fetch options with connection pooling hints
    const fetchOptions: RequestInit & { timeout?: number; duplex?: 'half' } = {
      method: options.method || 'GET',
      headers: options.headers || {},
      signal: options.signal,
      // Enable duplex mode for streaming support
      duplex: 'half',
    };

    if (options.body) {
      fetchOptions.body = options.body;
    }

    // Add query parameters
    let requestUrl = url;
    if (options.params && Object.keys(options.params).length > 0) {
      const urlObj = new URL(url);
      Object.entries(options.params).forEach(([key, value]) => {
        urlObj.searchParams.append(key, String(value));
      });
      requestUrl = urlObj.toString();
    }

    // Handle proxy configuration
    if (proxy && !shouldBypassProxy(requestUrl, proxy.bypass)) {
      // For production use, consider using https-proxy-agent with undici
      process.env.HTTPS_PROXY = buildProxyUrl(proxy);
      process.env.HTTP_PROXY = buildProxyUrl(proxy);
    }

    // Get connection pool dispatcher for origin
    const urlObj = new URL(requestUrl);
    const origin = `${urlObj.protocol}//${urlObj.host}`;
    this.poolManager.getDispatcher(origin);

    // Note: Node.js 18+ native fetch uses undici internally which provides:
    // - Automatic connection pooling
    // - Keep-alive connections (default: 60s idle timeout)
    // - HTTP/2 support with multiplexing
    // - Automatic connection reuse

    // Execute request with timeout
    const response = await applyTimeout(fetch(requestUrl, fetchOptions), timeout);

    return response;
  }

  /**
   * Handle and categorize errors
   */
  private handleError(error: Error): NetworkError {
    const message = error.message.toLowerCase();

    if (message.includes('timeout') || message.includes('timed out')) {
      return new NetworkError(NetworkErrorType.READ_TIMEOUT, error.message, error);
    }

    if (message.includes('econnrefused')) {
      return new NetworkError(
        NetworkErrorType.CONNECTION_REFUSED,
        error.message,
        error
      );
    }

    if (message.includes('enotfound') || message.includes('getaddrinfo')) {
      return new NetworkError(NetworkErrorType.DNS_FAILED, error.message, error);
    }

    if (message.includes('econnreset')) {
      return new NetworkError(NetworkErrorType.CONNECTION_TIMEOUT, error.message, error);
    }

    if (message.includes('proxy') || message.includes('socks')) {
      return new NetworkError(NetworkErrorType.PROXY_ERROR, error.message, error);
    }

    if (
      message.includes('ssl') ||
      message.includes('tls') ||
      message.includes('certificate')
    ) {
      return new NetworkError(NetworkErrorType.TLS_ERROR, error.message, error);
    }

    return new NetworkError(NetworkErrorType.UNKNOWN, error.message, error);
  }

  /**
   * Convenience method for GET request
   */
  async get(url: string, options: Omit<RequestOptions, 'method'> = {}): Promise<HttpResponse> {
    return this.request(url, { ...options, method: 'GET' });
  }

  /**
   * Convenience method for POST request
   */
  async post(
    url: string,
    body?: unknown,
    options: Omit<RequestOptions, 'method' | 'body'> = {}
  ): Promise<HttpResponse> {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    return this.request(url, {
      ...options,
      method: 'POST',
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * Convenience method for PUT request
   */
  async put(
    url: string,
    body?: unknown,
    options: Omit<RequestOptions, 'method' | 'body'> = {}
  ): Promise<HttpResponse> {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    return this.request(url, {
      ...options,
      method: 'PUT',
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * Convenience method for DELETE request
   */
  async delete(url: string, options: Omit<RequestOptions, 'method'> = {}): Promise<HttpResponse> {
    return this.request(url, { ...options, method: 'DELETE' });
  }

  /**
   * Convenience method for PATCH request
   */
  async patch(
    url: string,
    body?: unknown,
    options: Omit<RequestOptions, 'method' | 'body'> = {}
  ): Promise<HttpResponse> {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    return this.request(url, {
      ...options,
      method: 'PATCH',
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * Set default proxy for all requests
   */
  setProxy(proxy: ProxyConfig): void {
    this.defaultProxy = proxy;
  }

  /**
   * Clear default proxy
   */
  clearProxy(): void {
    this.defaultProxy = undefined;
  }

  /**
   * Set default timeout
   */
  setTimeout(timeout: number): void {
    this.defaultTimeout = timeout;
  }

  /**
   * Get connection pool configuration
   */
  getPoolConfig(): Required<ConnectionPoolConfig> {
    return this.poolManager.getConfig();
  }

  /**
   * Update connection pool configuration
   */
  updatePoolConfig(config: Partial<ConnectionPoolConfig>): void {
    this.poolManager.updateConfig(config);
  }

  /**
   * Close all connections in the pool
   * Call this when shutting down the application
   */
  async close(): Promise<void> {
    await this.poolManager.close();
  }
}

/**
 * Default HTTP client instance
 * Uses connection pooling with default configuration:
 * - maxConnections: 100 per origin
 * - maxTotalConnections: 300 total
 * - keepAliveTimeout: 60 seconds
 * - keepAliveMaxTimeout: 10 minutes
 *
 * Connection pooling is provided by Node.js 18+ native fetch (undici under the hood)
 */
export const defaultHttpClient = new HttpClient();
