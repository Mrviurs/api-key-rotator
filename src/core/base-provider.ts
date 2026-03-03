/**
 * Base Provider Abstract Class
 * Provides common functionality for all API providers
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

export abstract class BaseProvider implements Provider {
  readonly name: string;
  protected keys: ApiKey[] = [];
  protected storage: SecureStorage;
  protected info: ProviderInfo;
  protected httpClient: HttpClient;

  constructor(name: string, storage: SecureStorage, info: ProviderInfo, proxy?: ProxyConfig) {
    this.name = name;
    this.storage = storage;
    this.info = info;
    this.httpClient = new HttpClient({ proxy });
  }

  /**
   * Set proxy configuration for this provider
   */
  setProxy(proxy: ProxyConfig): void {
    this.httpClient.setProxy(proxy);
  }

  /**
   * Clear proxy configuration
   */
  clearProxy(): void {
    this.httpClient.clearProxy();
  }

  /**
   * Get HTTP client for making requests
   */
  getHttpClient(): HttpClient {
    return this.httpClient;
  }

  /**
   * Get provider information
   */
  getInfo(): ProviderInfo {
    return this.info;
  }

  /**
   * Validate an API key
   * Must be implemented by each provider
   */
  abstract validateKey(key: string): Promise<boolean>;

  /**
   * Get current usage/quota for a key
   * Default implementation returns stored quota, can be overridden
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
   * Rotate to the next available key
   * Common implementation for all providers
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
   * Add a new API key
   * Common implementation with validation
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
   * Remove an API key
   * Common implementation for all providers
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

    this.keys = this.keys.filter((k) => k.id !== keyId);
    await this.saveToStorage();
  }

  /**
   * Update key priority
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
   * Update key quota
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
   * List all keys (with masked values)
   * Returns a copy to prevent external modification
   */
  listKeys(): ApiKey[] {
    return [...this.keys].map((key) => ({
      ...key,
      value: this.maskKey(key.value),
    }));
  }

  /**
   * Get current active key (with plain value for internal use)
   * Common implementation for all providers
   */
  getCurrentKey(): ApiKey | undefined {
    const config = this.getConfig();
    return this.keys.find((k) => k.id === config.currentKeyId);
  }

  /**
   * Get provider configuration
   * Common implementation for all providers
   */
  getConfig(): ProviderConfig {
    return {
      keys: this.keys.map((key) => ({ ...key, value: this.maskKey(key.value) })),
      strategy: 'manual',
      currentKeyId: this.keys[0]?.id,
    };
  }

  /**
   * Load keys from storage
   * Decrypts and restores keys
   */
  async loadFromStorage(): Promise<void> {
    const config = this.storage.getConfig();
    const providerConfig = config.providers[this.name] as any;

    if (!providerConfig?.keys) {
      return;
    }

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
   * Test connection with current key
   */
  async testConnection(): Promise<boolean> {
    const currentKey = this.getCurrentKey();
    if (!currentKey) {
      return false;
    }
    return this.validateKey(currentKey.value);
  }

  /**
   * Get raw API key value for making requests
   * This should only be used internally
   */
  getRawKey(keyId?: string): string | undefined {
    const key = keyId
      ? this.keys.find((k) => k.id === keyId)
      : this.getCurrentKey();
    return key?.value;
  }

  /**
   * Fetch usage from provider API
   * Can be overridden by specific providers
   */
  protected async fetchUsageFromApi(
    key: string
  ): Promise<{ used: number; max: number; resetAt?: Date } | null> {
    return null;
  }

  /**
   * Get the next key based on priority or round-robin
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
   * Set a key as active
   */
  protected async setActiveKey(keyId: string): Promise<void> {
    const key = this.keys.find((k) => k.id === keyId);
    if (!key) {
      throw new Error(`Key ${keyId} not found`);
    }

    key.lastUsedAt = new Date();
    await this.saveToStorage();
  }

  /**
   * Save keys to storage with encryption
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
   * Mask API key for display
   */
  protected maskKey(key: string): string {
    if (key.length <= 12) {
      return '*'.repeat(key.length);
    }
    return `${key.slice(0, 8)}...${key.slice(-4)}`;
  }

  /**
   * Get default quota for this provider
   * Can be overridden by specific providers
   */
  protected getDefaultQuota(): number {
    return 1000000;
  }
}
