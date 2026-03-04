/**
 * Base Provider Abstract Class
 *
 * Provides common functionality for all API providers including key management,
 * rotation logic, storage persistence, and HTTP client configuration.
 *
 * This class should be extended by all provider implementations. It implements
 * the Provider interface and provides default implementations for common operations.
 *
 * @example
 * ```typescript
 * import { BaseProvider } from './base-provider.js';
 * import { ProviderInfo } from './provider.js';
 * import { SecureStorage } from './storage.js';
 *
 * export class CustomProvider extends BaseProvider {
 *   constructor(storage: SecureStorage) {
 *     const info: ProviderInfo = {
 *       name: 'custom',
 *       displayName: 'Custom AI',
 *       baseUrl: 'https://api.custom.ai',
 *       documentation: 'https://docs.custom.ai',
 *       defaultModel: 'custom-model-v1',
 *       supportedFeatures: ['streaming'],
 *     };
 *     super('custom', storage, info);
 *   }
 *
 *   // Required: Implement key validation
 *   async validateKey(key: string): Promise<boolean> {
 *     // Validate the key with the provider's API
 *     const response = await fetch('https://api.custom.ai/validate', {
 *       headers: { 'Authorization': `Bearer ${key}` }
 *     });
 *     return response.ok;
 *   }
 *
 *   // Optional: Override quota
 *   protected getDefaultQuota(): number {
 *     return 500000; // Custom quota limit
 *   }
 *
 *   // Optional: Fetch usage from API
 *   protected async fetchUsageFromApi(key: string) {
 *     const response = await fetch('https://api.custom.ai/usage', {
 *       headers: { 'Authorization': `Bearer ${key}` }
 *     });
 *     const data = await response.json();
 *     return { used: data.used, max: data.max, resetAt: new Date(data.resetAt) };
 *   }
 * }
 * ```
 *
 * @abstract
 * @class BaseProvider
 * @implements {Provider}
 */

import {
  Provider,
  ApiKey,
  ProviderConfig,
  RotationResult,
  ProviderInfo,
  UsageInfo,
  ProviderFeature,
} from './provider.js';
import { SecureStorage } from './storage.js';
import { HttpClient, ProxyConfig } from '../network/index.js';

/**
 * Abstract base class for AI service providers.
 *
 * Implements common functionality for key management, rotation, storage persistence,
 * and HTTP client configuration. Provider implementations must extend this class
 * and implement the abstract validateKey method.
 *
 * @abstract
 * @class BaseProvider
 * @implements {Provider}
 */
export abstract class BaseProvider implements Provider {
  /**
   * The unique name identifier for this provider.
   *
   * @type {string}
   * @readonly
   */
  readonly name: string;

  /**
   * Internal array of API keys managed by this provider.
   * Keys are stored decrypted in memory for active use.
   *
   * @protected
   * @type {ApiKey[]}
   */
  protected keys: ApiKey[] = [];

  /**
   * ID of the currently active API key.
   *
   * @protected
   * @type {string | undefined}
   */
  protected currentKeyId?: string;

  /**
   * Secure storage instance for persisting encrypted keys.
   *
   * @protected
   * @type {SecureStorage}
   */
  protected storage: SecureStorage;

  /**
   * Provider information including display name, base URL, and features.
   *
   * @protected
   * @type {ProviderInfo}
   */
  protected info: ProviderInfo;

  /**
   * HTTP client for making API requests with proxy support.
   *
   * @protected
   * @type {HttpClient}
   */
  protected httpClient: HttpClient;

  /**
   * Creates a new BaseProvider instance.
   *
   * @param {string} name - Unique provider name identifier
   * @param {SecureStorage} storage - Secure storage instance for key persistence
   * @param {ProviderInfo} info - Provider metadata and capabilities
   * @param {ProxyConfig} [proxy] - Optional proxy configuration for HTTP requests
   *
   * @example
   * ```typescript
   * const info: ProviderInfo = {
   *   name: 'anthropic',
   *   displayName: 'Anthropic (Claude)',
   *   baseUrl: 'https://api.anthropic.com',
   *   documentation: 'https://docs.anthropic.com',
   *   defaultModel: 'claude-3-5-sonnet-20241022',
   *   supportedFeatures: ['streaming', 'function-calling', 'vision'],
   * };
   * super('anthropic', storage, info);
   * ```
   */
  constructor(name: string, storage: SecureStorage, info: ProviderInfo, proxy?: ProxyConfig) {
    this.name = name;
    this.storage = storage;
    this.info = info;
    this.httpClient = new HttpClient({ proxy });
  }

  /**
   * Sets the proxy configuration for this provider's HTTP client.
   *
   * @param {ProxyConfig} proxy - Proxy configuration including host, port, and auth
   *
   * @example
   * ```typescript
   * provider.setProxy({
   *   protocol: 'http',
   *   host: 'proxy.example.com',
   *   port: 8080,
   *   auth: { username: 'user', password: 'pass' }
   * });
   * ```
   */
  setProxy(proxy: ProxyConfig): void {
    this.httpClient.setProxy(proxy);
  }

  /**
   * Clears the proxy configuration for this provider.
   *
   * @example
   * ```typescript
   * provider.clearProxy();
   * ```
   */
  clearProxy(): void {
    this.httpClient.clearProxy();
  }

  /**
   * Gets the HTTP client instance used by this provider.
   *
   * @returns {HttpClient} The HTTP client for making requests
   *
   * @example
   * ```typescript
   * const client = provider.getHttpClient();
   * const response = await client.get('https://api.example.com/data');
   * ```
   */
  getHttpClient(): HttpClient {
    return this.httpClient;
  }

  /**
   * Gets the provider information metadata.
   *
   * @returns {ProviderInfo} Provider information including name, URL, and features
   *
   * @example
   * ```typescript
   * const info = provider.getInfo();
   * console.log(info.displayName); // 'Anthropic (Claude)'
   * console.log(info.supportedFeatures); // ['streaming', 'function-calling', ...]
   * ```
   */
  getInfo(): ProviderInfo {
    return this.info;
  }

  /**
   * Validates an API key with the provider's API.
   *
   * This method must be implemented by each provider to verify that a key
   * is valid by making a request to the provider's API.
   *
   * @abstract
   * @param {string} key - The API key to validate
   * @returns {Promise<boolean>} True if the key is valid, false otherwise
   *
   * @example
   * ```typescript
   * async validateKey(key: string): Promise<boolean> {
   *   const response = await fetch('https://api.example.com/validate', {
   *     headers: { 'Authorization': `Bearer ${key}` }
   *   });
   *   return response.ok;
   * }
   * ```
   */
  abstract validateKey(key: string): Promise<boolean>;

  /**
   * Gets the current usage/quota information for an API key.
   *
   * First checks stored quota information, then attempts to fetch from the
   * provider's API if available. Falls back to default quota if neither
   * source has data.
   *
   * @param {string} key - The API key to get usage for
   * @returns {Promise<UsageInfo>} Usage information including used, max, remaining, and percentage
   *
   * @example
   * ```typescript
   * const currentKey = provider.getCurrentKey();
   * const usage = await provider.getUsage(currentKey.value);
   * console.log(`Used: ${usage.used}/${usage.max} (${usage.percentageUsed}%)`);
   * ```
   */
  async getUsage(key: string): Promise<UsageInfo> {
    const storedKey = this.keys.find((k) => k.value === key);
    if (storedKey?.quota) {
      const used = storedKey.quota.used;
      const max = storedKey.quota.max;
      return {
        used,
        max,
        remaining: max - used,
        resetAt: storedKey.quota.resetAt,
        percentageUsed: (used / max) * 100,
      };
    }

    // Try to fetch usage from API
    const apiUsage = await this.fetchUsageFromApi(key);
    if (apiUsage) {
      return {
        used: apiUsage.used,
        max: apiUsage.max,
        remaining: apiUsage.max - apiUsage.used,
        resetAt: apiUsage.resetAt,
        percentageUsed: (apiUsage.used / apiUsage.max) * 100,
      };
    }

    // Return default quota
    const max = this.getDefaultQuota();
    return {
      used: 0,
      max,
      remaining: max,
      percentageUsed: 0,
    };
  }

  /**
   * Rotates to the next available API key.
   *
   * Selects the next key based on priority and round-robin logic.
   * Higher priority keys are preferred, with least recently used
   * breaking ties.
   *
   * @returns {Promise<RotationResult>} Result of the rotation operation
   *
   * @example
   * ```typescript
   * const result = await provider.rotate();
   * if (result.success) {
   *   console.log(`Rotated from ${result.previousKeyId} to ${result.newKeyId}`);
   * }
   * ```
   */
  async rotate(): Promise<RotationResult> {
    const currentKey = this.getCurrentKey();
    const nextKey = this.getNextKey();

    if (!nextKey) {
      return {
        success: false,
        reason: 'No available keys to rotate to',
        timestamp: new Date(),
      };
    }

    const previousKeyId = currentKey?.id;
    await this.setActiveKey(nextKey.id);

    return {
      success: true,
      previousKeyId,
      newKeyId: nextKey.id,
      reason: 'Rotation completed successfully',
      timestamp: new Date(),
    };
  }

  /**
   * Adds a new API key to this provider.
   *
   * Validates the key before adding. Throws an error if validation fails.
   *
   * @param {string} key - The API key to add
   * @param {number} [priority=0] - Priority for rotation (higher = preferred)
   * @returns {Promise<void>}
   * @throws {Error} If the key is invalid
   *
   * @example
   * ```typescript
   * await provider.addKey('sk-ant-...', 100); // High priority
   * await provider.addKey('sk-ant-...', 0);   // Low priority
   * ```
   */
  async addKey(key: string, priority = 0): Promise<void> {
    const valid = await this.validateKey(key);
    if (!valid) {
      throw new Error(`Invalid API key for ${this.info.displayName}`);
    }

    const newKey: ApiKey = {
      id: `${this.name}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      value: key,
      priority,
      createdAt: new Date(),
    };

    this.keys.push(newKey);
    await this.saveToStorage();
  }

  /**
   * Removes an API key from this provider.
   *
   * @param {string} keyId - The ID of the key to remove
   * @returns {Promise<void>}
   * @throws {Error} If the key doesn't exist or is the only remaining key
   *
   * @example
   * ```typescript
   * await provider.removeKey('anthropic-1234567890-abc123');
   * ```
   */
  async removeKey(keyId: string): Promise<void> {
    const keyExists = this.keys.some((k) => k.id === keyId);
    if (!keyExists) {
      throw new Error(`Key ${keyId} not found`);
    }

    // Prevent removing the only key
    if (this.keys.length === 1) {
      throw new Error('Cannot remove the only remaining key');
    }

    // Check if we're removing the current key
    const isCurrentKey = this.currentKeyId === keyId;

    this.keys = this.keys.filter((k) => k.id !== keyId);

    // If we removed the current key, switch to another one
    if (isCurrentKey && this.keys.length > 0) {
      this.currentKeyId = this.keys[0].id;
    }

    await this.saveToStorage();
  }

  /**
   * Updates the priority of an API key.
   *
   * @param {string} keyId - The ID of the key to update
   * @param {number} priority - New priority value (higher = preferred)
   * @returns {Promise<void>}
   * @throws {Error} If the key doesn't exist
   *
   * @example
   * ```typescript
   * await provider.updateKeyPriority('anthropic-1234567890-abc123', 100);
   * ```
   */
  async updateKeyPriority(keyId: string, priority: number): Promise<void> {
    const key = this.keys.find((k) => k.id === keyId);
    if (!key) {
      throw new Error(`Key ${keyId} not found`);
    }

    key.priority = priority;
    await this.saveToStorage();
  }

  /**
   * Updates the quota information for an API key.
   *
   * @param {string} keyId - The ID of the key to update
   * @param {Object} quota - Quota information
   * @param {number} quota.max - Maximum quota
   * @param {number} [quota.used] - Current usage (defaults to 0 or existing value)
   * @param {Date} [quota.resetAt] - When the quota resets
   * @returns {Promise<void>}
   * @throws {Error} If the key doesn't exist
   *
   * @example
   * ```typescript
   * await provider.updateKeyQuota('anthropic-1234567890-abc123', {
   *   max: 1000000,
   *   used: 50000,
   *   resetAt: new Date('2024-02-01')
   * });
   * ```
   */
  async updateKeyQuota(
    keyId: string,
    quota: { max: number; used?: number; resetAt?: Date }
  ): Promise<void> {
    const key = this.keys.find((k) => k.id === keyId);
    if (!key) {
      throw new Error(`Key ${keyId} not found`);
    }

    key.quota = {
      max: quota.max,
      used: quota.used ?? key.quota?.used ?? 0,
      resetAt: quota.resetAt,
    };
    await this.saveToStorage();
  }

  /**
   * Lists all API keys for this provider with masked values.
   *
   * Returns a copy of the keys array to prevent external modification.
   * Key values are masked for security (first 8 chars + last 4 chars).
   *
   * @returns {ApiKey[]} Array of keys with masked values
   *
   * @example
   * ```typescript
   * const keys = provider.listKeys();
   * keys.forEach(key => {
   *   console.log(`${key.id}: ${key.value}`); // 'sk-ant-...abcd'
   * });
   * ```
   */
  listKeys(): ApiKey[] {
    return [...this.keys].map((key) => ({
      ...key,
      value: this.maskKey(key.value),
    }));
  }

  /**
   * Gets the currently active API key with its plain value.
   *
   * The plain value is included for internal use (making API requests).
   * Use carefully and never log or expose the returned value.
   *
   * @returns {ApiKey | undefined} The current key or undefined if none is set
   *
   * @example
   * ```typescript
   * const currentKey = provider.getCurrentKey();
   * if (currentKey) {
   *   const response = await fetch('https://api.example.com', {
   *     headers: { 'Authorization': `Bearer ${currentKey.value}` }
   *   });
   * }
   * ```
   */
  getCurrentKey(): ApiKey | undefined {
    const config = this.getConfig();
    return this.keys.find((k) => k.id === config.currentKeyId);
  }

  /**
   * Gets the provider configuration.
   *
   * @returns {ProviderConfig} Current provider configuration
   *
   * @example
   * ```typescript
   * const config = provider.getConfig();
   * console.log(config.strategy); // 'manual'
   * console.log(config.keys); // Array of keys with masked values
   * ```
   */
  getConfig(): ProviderConfig {
    // Return stored currentKeyId, or fall back to first key if not set
    const currentKeyId = this.currentKeyId ?? this.keys[0]?.id;
    return {
      keys: this.keys.map((key) => ({ ...key, value: this.maskKey(key.value) })),
      strategy: 'manual',
      currentKeyId,
    };
  }

  /**
   * Loads API keys from encrypted storage.
   *
   * Decrypts and restores keys from the secure storage into memory.
   * Should be called after creating a provider instance.
   *
   * @returns {Promise<void>}
   *
   * @example
   * ```typescript
   * const provider = new AnthropicProvider(storage);
   * await provider.loadFromStorage();
   * const keys = provider.listKeys();
   * ```
   */
  async loadFromStorage(): Promise<void> {
    const config = this.storage.getConfig();
    const providerConfig = config.providers[this.name] as any;

    if (!providerConfig?.keys) {
      return;
    }

    // Load current key ID from storage
    this.currentKeyId = providerConfig.currentKeyId;

    this.keys = providerConfig.keys.map((key: any) => {
      let value = '';
      if (key.encrypted) {
        value = this.storage.decrypt(
          key.encrypted.data,
          key.encrypted.iv,
          key.encrypted.authTag
        );
      }

      return {
        id: key.id,
        value,
        priority: key.priority,
        quota: key.quota,
        createdAt: new Date(key.createdAt),
        lastUsedAt: key.lastUsedAt ? new Date(key.lastUsedAt) : undefined,
        metadata: key.metadata,
      } as ApiKey;
    });
  }

  /**
   * Tests the connection with the current API key.
   *
   * Validates the currently active key by calling the provider's
   * validation endpoint.
   *
   * @returns {Promise<boolean>} True if connection is successful, false otherwise
   *
   * @example
   * ```typescript
   * const isConnected = await provider.testConnection();
   * if (isConnected) {
   *   console.log('Connection successful');
   * }
   * ```
   */
  async testConnection(): Promise<boolean> {
    const currentKey = this.getCurrentKey();
    if (!currentKey) {
      return false;
    }
    return this.validateKey(currentKey.value);
  }

  /**
   * Gets the raw (unmasked) API key value for making requests.
   *
   * This method should only be used internally for making API requests.
   * Never log or expose the returned value.
   *
   * @param {string} [keyId] - Optional key ID (defaults to current key)
   * @returns {string | undefined} The raw key value or undefined if not found
   *
   * @example
   * ```typescript
   * const rawKey = provider.getRawKey();
   * const response = await fetch('https://api.example.com', {
   *   headers: { 'Authorization': `Bearer ${rawKey}` }
   * });
   * ```
   */
  getRawKey(keyId?: string): string | undefined {
    const key = keyId
      ? this.keys.find((k) => k.id === keyId)
      : this.getCurrentKey();
    return key?.value;
  }

  /**
   * Fetches usage information from the provider's API.
   *
   * Can be overridden by provider implementations to fetch real-time
   * usage data from the provider's API.
   *
   * @protected
   * @param {string} key - The API key to fetch usage for
   * @returns {Promise<{ used: number; max: number; resetAt?: Date } | null>} Usage data or null if unavailable
   *
   * @example
   * ```typescript
   * protected async fetchUsageFromApi(key: string) {
   *   const response = await fetch('https://api.example.com/usage', {
   *     headers: { 'Authorization': `Bearer ${key}` }
   *   });
   *   const data = await response.json();
   *   return { used: data.used, max: data.max, resetAt: new Date(data.resetAt) };
   * }
   * ```
   */
  protected async fetchUsageFromApi(
    key: string
  ): Promise<{ used: number; max: number; resetAt?: Date } | null> {
    return null;
  }

  /**
   * Gets the next key for rotation based on priority and round-robin.
   *
   * Keys are sorted by priority (higher first), then by last used time
   * (least recently used preferred). Returns the key after the current
   * one in the sorted list, wrapping around if necessary.
   *
   * @protected
   * @returns {ApiKey | undefined} The next key or undefined if no keys exist
   */
  protected getNextKey(): ApiKey | undefined {
    if (this.keys.length === 0) {
      return undefined;
    }

    // Sort by priority (higher first) and then by last used time
    const sortedKeys = [...this.keys].sort((a, b) => {
      if (a.priority !== b.priority) {
        return b.priority - a.priority; // Higher priority first
      }
      // If priorities are equal, prefer least recently used
      const aTime = a.lastUsedAt?.getTime() ?? 0;
      const bTime = b.lastUsedAt?.getTime() ?? 0;
      return aTime - bTime;
    });

    // Get current key
    const current = this.getCurrentKey();
    const currentIndex = sortedKeys.findIndex((k) => k.id === current?.id);

    // Return next key (or first if current is last or not found)
    const nextIndex = (currentIndex + 1) % sortedKeys.length;
    return sortedKeys[nextIndex];
  }

  /**
   * Sets a key as the active key.
   *
   * Updates the key's lastUsedAt timestamp and persists to storage.
   *
   * @protected
   * @param {string} keyId - The ID of the key to set as active
   * @returns {Promise<void>}
   * @throws {Error} If the key doesn't exist
   */
  protected async setActiveKey(keyId: string): Promise<void> {
    const key = this.keys.find((k) => k.id === keyId);
    if (!key) {
      throw new Error(`Key ${keyId} not found`);
    }

    // Update the current key ID
    this.currentKeyId = keyId;
    key.lastUsedAt = new Date();
    await this.saveToStorage();
  }

  /**
   * Saves all keys to encrypted storage.
   *
   * Encrypts all keys and persists them to secure storage.
   *
   * @protected
   * @returns {Promise<void>}
   */
  protected async saveToStorage(): Promise<void> {
    const config = this.storage.getConfig();

    // Encrypt keys before storing
    const encryptedKeys = this.keys.map((key) => {
      const { encrypted, iv, authTag } = this.storage.encrypt(key.value);
      return {
        id: key.id,
        value: '', // Never store plain values
        encrypted: { data: encrypted, iv, authTag },
        priority: key.priority,
        quota: key.quota,
        createdAt: key.createdAt.toISOString(),
        lastUsedAt: key.lastUsedAt?.toISOString(),
        metadata: key.metadata,
      };
    });

    config.providers[this.name] = {
      keys: encryptedKeys,
      currentKeyId: this.getCurrentKey()?.id,
    };

    await this.storage.saveConfig(config);
  }

  /**
   * Masks an API key for display purposes.
   *
   * Shows the first 8 and last 4 characters, masking the middle.
   * For keys shorter than 12 characters, shows all asterisks.
   *
   * @protected
   * @param {string} key - The API key to mask
   * @returns {string} The masked key (e.g., 'sk-ant-...abcd')
   *
   * @example
   * ```typescript
   * const masked = this.maskKey('sk-ant-api1234567890abcd');
   * console.log(masked); // 'sk-ant-a...abcd'
   * ```
   */
  protected maskKey(key: string): string {
    if (key.length <= 12) {
      return '*'.repeat(key.length);
    }
    return `${key.slice(0, 8)}...${key.slice(-4)}`;
  }

  /**
   * Gets the default quota limit for this provider.
   *
   * Can be overridden by provider implementations to return
   * provider-specific default quotas.
   *
   * @protected
   * @returns {number} The default quota limit
   *
   * @example
   * ```typescript
   * protected getDefaultQuota(): number {
   *   return 1000000; // 1M tokens
   * }
   * ```
   */
  protected getDefaultQuota(): number {
    return 1000000;
  }
}
