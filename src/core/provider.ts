/**
 * Provider abstract interface
 * All API providers must implement this interface
 */

export interface ApiKey {
  id: string;
  value: string;
  priority: number;
  quota?: {
    max: number;
    used: number;
    resetAt?: Date;
  };
  createdAt: Date;
  lastUsedAt?: Date;
  metadata?: Record<string, unknown>;
}

export interface ProviderConfig {
  keys: ApiKey[];
  strategy: RotationStrategy;
  currentKeyId?: string;
  settings?: Record<string, unknown>;
}

export type RotationStrategy = 'schedule' | 'quota' | 'manual';

export interface RotationResult {
  success: boolean;
  previousKeyId?: string;
  newKeyId?: string;
  reason: string;
  timestamp: Date;
}

export interface ProviderInfo {
  name: string;
  displayName: string;
  baseUrl: string;
  documentation: string;
  defaultModel?: string;
  supportedFeatures: ProviderFeature[];
}

export type ProviderFeature =
  | 'streaming'
  | 'function-calling'
  | 'image-input'
  | 'vision'
  | 'usage-tracking'
  | 'batch-requests';

export interface UsageInfo {
  used: number;
  max: number;
  remaining: number;
  resetAt?: Date;
  percentageUsed: number;
}

export interface Provider {
  /**
   * Provider name (e.g., 'anthropic', 'openai')
   */
  readonly name: string;

  /**
   * Get provider information
   */
  getInfo(): ProviderInfo;

  /**
   * Validate an API key
   */
  validateKey(key: string): Promise<boolean>;

  /**
   * Get current usage/quota for a key
   */
  getUsage(key: string): Promise<UsageInfo>;

  /**
   * Rotate to the next available key
   */
  rotate(): Promise<RotationResult>;

  /**
   * Add a new API key
   */
  addKey(key: string, priority?: number): Promise<void>;

  /**
   * Remove an API key
   */
  removeKey(keyId: string): Promise<void>;

  /**
   * Update key priority
   */
  updateKeyPriority(keyId: string, priority: number): Promise<void>;

  /**
   * Update key quota
   */
  updateKeyQuota(
    keyId: string,
    quota: { max: number; used?: number; resetAt?: Date }
  ): Promise<void>;

  /**
   * List all keys (with masked values)
   */
  listKeys(): ApiKey[];

  /**
   * Get current active key (with plain value for internal use)
   */
  getCurrentKey(): ApiKey | undefined;

  /**
   * Get provider configuration
   */
  getConfig(): ProviderConfig;

  /**
   * Load keys from storage
   */
  loadFromStorage(): Promise<void>;

  /**
   * Test connection with current key
   */
  testConnection(): Promise<boolean>;

  /**
   * Get raw API key value for making requests
   * This should only be used internally
   */
  getRawKey(keyId?: string): string | undefined;
}
