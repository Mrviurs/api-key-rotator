/**
 * Proxy Support for HTTP Requests
 * Provides HTTP/HTTPS proxy configuration with authentication support
 *
 * SECURITY NOTE:
 * - Proxy credentials are encrypted at rest via ConfigStore
 * - Basic authentication uses base64 encoding (not encryption) - use HTTPS
 * - Consider using digest authentication or token-based auth where available
 */

export interface ProxyConfig {
  /** Proxy URL (e.g., http://proxy.example.com:8080) */
  url: string;
  /** Proxy username (optional) */
  username?: string;
  /** Proxy password (optional, stored encrypted) */
  password?: string;
  /** Bypass proxy for these hosts (optional) */
  bypass?: string[];
}

export interface ProxyAgentOptions {
  proxy: ProxyConfig;
  keepAlive?: boolean;
  timeout?: number;
}

/**
 * Create a proxy-aware fetch function
 */
export function createProxyFetch(proxyConfig?: ProxyConfig): typeof fetch {
  if (!proxyConfig || !proxyConfig.url) {
    return fetch;
  }

  return async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

    // Check if URL should bypass proxy
    if (shouldBypassProxy(url, proxyConfig)) {
      return fetch(input, init);
    }

    // Create proxied request
    const proxiedInit = { ...init };

    // For HTTPS proxies, we need to use the CONNECT method or a proxy agent
    // Node.js fetch supports proxy via HTTP_PROXY / HTTPS_PROXY environment variables
    // But we can also manually construct the request

    // Set proxy authentication if provided
    if (proxyConfig.username && proxyConfig.password) {
      const auth = btoa(`${proxyConfig.username}:${proxyConfig.password}`);
      proxiedInit.headers = {
        ...proxiedInit.headers,
        'Proxy-Authorization': `Basic ${auth}`,
      };
    }

    // Use the proxy
    try {
      const proxyUrl = new URL(proxyConfig.url);
      const targetUrl = new URL(url);

      // For HTTP proxies, we can use fetch directly with the proxy
      if (proxyUrl.protocol === 'http:') {
        // Create a new request through the proxy
        const proxyRequest = new Request(new URL(proxyUrl.href + targetUrl.href), proxiedInit);
        return fetch(proxyRequest, proxiedInit);
      }

      // For HTTPS, the fetch API will use the environment variables
      // Set them temporarily for this request
      const originalHttpProxy = process.env.HTTP_PROXY;
      const originalHttpsProxy = process.env.HTTPS_PROXY;

      if (targetUrl.protocol === 'http:') {
        process.env.HTTP_PROXY = proxyConfig.url;
      } else {
        process.env.HTTPS_PROXY = proxyConfig.url;
      }

      try {
        const response = await fetch(input, proxiedInit);
        return response;
      } finally {
        // Restore environment variables
        if (originalHttpProxy !== undefined) {
          process.env.HTTP_PROXY = originalHttpProxy;
        } else {
          delete process.env.HTTP_PROXY;
        }
        if (originalHttpsProxy !== undefined) {
          process.env.HTTPS_PROXY = originalHttpsProxy;
        } else {
          delete process.env.HTTPS_PROXY;
        }
      }
    } catch (error) {
      // Fallback to direct fetch if proxy fails
      console.warn(`Proxy request failed, falling back to direct: ${error}`);
      return fetch(input, init);
    }
  };
}

/**
 * Check if a URL should bypass the proxy
 */
function shouldBypassProxy(url: string, proxyConfig: ProxyConfig): boolean {
  if (!proxyConfig.bypass || proxyConfig.bypass.length === 0) {
    return false;
  }

  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;

    return proxyConfig.bypass.some(pattern => {
      // Simple pattern matching (can be extended)
      if (pattern === 'localhost' || pattern === '127.0.0.1') {
        return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
      }
      return hostname.endsWith(pattern);
    });
  } catch {
    return false;
  }
}

/**
 * Parse proxy URL from environment or config
 */
export function parseProxyConfig(proxyUrl?: string): ProxyConfig | undefined {
  if (!proxyUrl) {
    // Check environment variables
    proxyUrl = process.env.HTTP_PROXY || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.https_proxy;
  }

  if (!proxyUrl) {
    return undefined;
  }

  try {
    const url = new URL(proxyUrl);

    const config: ProxyConfig = {
      url: `${url.protocol}//${url.host}`,
    };

    if (url.username) {
      config.username = decodeURIComponent(url.username);
    }
    if (url.password) {
      config.password = decodeURIComponent(url.password);
    }

    return config;
  } catch {
    return undefined;
  }
}

/**
 * Validate proxy configuration
 */
export function validateProxyConfig(config: ProxyConfig): { valid: boolean; error?: string } {
  if (!config.url) {
    return { valid: false, error: 'Proxy URL is required' };
  }

  try {
    const url = new URL(config.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { valid: false, error: 'Proxy must use HTTP or HTTPS protocol' };
    }
    return { valid: true };
  } catch (error) {
    return { valid: false, error: `Invalid proxy URL: ${error}` };
  }
}

/**
 * Test proxy connection
 */
export async function testProxyConnection(config: ProxyConfig, testUrl = 'https://www.google.com'): Promise<boolean> {
  try {
    const proxiedFetch = createProxyFetch(config);
    const response = await proxiedFetch(testUrl, { method: 'HEAD' });
    return response.ok || response.status < 500;
  } catch {
    return false;
  }
}
