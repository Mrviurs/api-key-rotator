/**
 * HTTP Client with Proxy Support
 */

import {
  ProxyConfig,
  RequestOptions,
  HttpResponse,
  TimeoutConfig,
  NetworkError,
  NetworkErrorType,
} from './types.js';
import { withRetry, calculateRetryDelay, sleep, DEFAULT_RETRY_CONFIG } from './retry.js';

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
 * HTTP Client class
 */
export class HttpClient {
  private defaultTimeout: number;
  private defaultProxy?: ProxyConfig;

  constructor(options?: { timeout?: number; proxy?: ProxyConfig }) {
    this.defaultTimeout = options?.timeout || 30000;
    this.defaultProxy = options?.proxy;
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
   * Execute the actual HTTP request
   */
  private async executeRequest(
    url: string,
    options: RequestOptions,
    timeout: number
  ): Promise<Response> {
    const proxy = options.proxy || this.defaultProxy;

    // Build fetch options
    const fetchOptions: RequestInit & { timeout?: number } = {
      method: options.method || 'GET',
      headers: options.headers || {},
      signal: options.signal,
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

    // In Node.js with proxy support, you would use a custom agent
    // For now, we set the HTTPS_PROXY environment variable approach
    // or use a library like https-proxy-agent
    if (proxy && !shouldBypassProxy(requestUrl, proxy.bypass)) {
      // Note: In a real Node.js implementation, use https-proxy-agent
      process.env.HTTPS_PROXY = buildProxyUrl(proxy);
      process.env.HTTP_PROXY = buildProxyUrl(proxy);
    }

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
}

/**
 * Default HTTP client instance
 */
export const defaultHttpClient = new HttpClient();
