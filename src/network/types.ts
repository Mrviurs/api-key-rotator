/**
 * Network Layer Types
 * Proxy configuration, HTTP client options, and network utilities
 */

/**
 * Proxy authentication credentials
 */
export interface ProxyAuth {
  /** Username for proxy authentication */
  username: string;
  /** Password for proxy authentication */
  password: string;
}

/**
 * Proxy configuration
 */
export interface ProxyConfig {
  /** Proxy protocol (http or https) */
  protocol: 'http' | 'https';
  /** Proxy host address */
  host: string;
  /** Proxy port number */
  port: number;
  /** Optional authentication credentials */
  auth?: ProxyAuth;
  /** URLs to bypass proxy (comma-separated or array) */
  bypass?: string[];
}

/**
 * Request timeout configuration
 */
export interface TimeoutConfig {
  /** Connection timeout in milliseconds */
  connect?: number;
  /** Read timeout in milliseconds */
  read?: number;
  /** Overall request timeout in milliseconds */
  request?: number;
}

/**
 * Retry configuration
 */
export interface RetryConfig {
  /** Maximum number of retry attempts */
  maxAttempts: number;
  /** Initial retry delay in milliseconds */
  initialDelay: number;
  /** Maximum retry delay in milliseconds */
  maxDelay: number;
  /** Backoff multiplier (exponential backoff) */
  backoffMultiplier: number;
  /** HTTP status codes that trigger retry */
  retryableStatusCodes: number[];
  /** Network errors that trigger retry */
  retryableErrors: string[];
}

/**
 * HTTP request options
 */
export interface RequestOptions {
  /** Request method */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD';
  /** Request headers */
  headers?: Record<string, string>;
  /** Request body (JSON string or Buffer) */
  body?: string | Buffer;
  /** Query parameters */
  params?: Record<string, string | number>;
  /** Request timeout */
  timeout?: TimeoutConfig;
  /** Retry configuration */
  retry?: RetryConfig;
  /** Proxy configuration */
  proxy?: ProxyConfig;
  /** Abort signal for request cancellation */
  signal?: AbortSignal;
}

/**
 * HTTP response
 */
export interface HttpResponse {
  /** Response status code */
  status: number;
  /** Response status text */
  statusText: string;
  /** Response headers */
  headers: Headers;
  /** Response body */
  body: string;
  /** Whether the response was retried */
  retried?: boolean;
  /** Number of retry attempts */
  attempt?: number;
}

/**
 * Network error types
 */
export enum NetworkErrorType {
  /** Connection timeout */
  CONNECTION_TIMEOUT = 'CONNECTION_TIMEOUT',
  /** Read timeout */
  READ_TIMEOUT = 'READ_TIMEOUT',
  /** Connection refused */
  CONNECTION_REFUSED = 'CONNECTION_REFUSED',
  /** DNS resolution failed */
  DNS_FAILED = 'DNS_FAILED',
  /** Proxy error */
  PROXY_ERROR = 'PROXY_ERROR',
  /** TLS/SSL error */
  TLS_ERROR = 'TLS_ERROR',
  /** Unknown network error */
  UNKNOWN = 'UNKNOWN',
}

/**
 * Network error
 */
export class NetworkError extends Error {
  constructor(
    public type: NetworkErrorType,
    message: string,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'NetworkError';
  }
}

/**
 * Health check result
 */
export interface HealthCheckResult {
  /** Whether the endpoint is healthy */
  healthy: boolean;
  /** Response time in milliseconds */
  latency: number;
  /** Error message if unhealthy */
  error?: string;
  /** Timestamp of the check */
  timestamp: Date;
}

/**
 * Failover configuration
 */
export interface FailoverConfig {
  /** Enable automatic failover */
  enabled: boolean;
  /** Health check interval in milliseconds */
  checkInterval: number;
  /** Number of consecutive failures before failover */
  failureThreshold: number;
  /** Number of consecutive successes before marking as healthy */
  successThreshold: number;
}

/**
 * Connection pool configuration
 */
export interface ConnectionPoolConfig {
  /** Maximum number of connections per origin */
  maxConnections?: number;
  /** Maximum number of connections total across all origins */
  maxTotalConnections?: number;
  /** Keep-alive timeout in milliseconds */
  keepAliveTimeout?: number;
  /** Keep-alive maximum timeout in milliseconds */
  keepAliveMaxTimeout?: number;
  /** Connection timeout in milliseconds */
  connectTimeout?: number;
}
