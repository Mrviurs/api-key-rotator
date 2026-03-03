/**
 * Configuration types for API Key Rotator
 */

import { ApiKey, RotationStrategy } from '../core/provider.js';

/**
 * Provider configuration stored in config file
 */
export interface ProviderConfigStorage {
  /** API keys list */
  keys: ApiKey[];
  /** Current active key ID */
  currentKeyId?: string;
  /** Rotation strategy */
  strategy: RotationStrategy;
  /** Strategy-specific parameters */
  strategyParams?: {
    /** Schedule interval in seconds (for 'schedule' strategy) */
    scheduleInterval?: number;
    /** Usage limit threshold 0-1 (for 'quota' strategy) */
    quotaThreshold?: number;
    /** Cron expression (for 'schedule' strategy) */
    cron?: string;
  };
}

/**
 * Global configuration
 */
export interface GlobalConfig {
  /** Proxy URL */
  proxy?: string;
  /** Health check interval in seconds */
  checkInterval: number;
  /** Enable auto-rotation on startup */
  autoRotateOnStartup?: boolean;
  /** Log level */
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
}

/**
 * Complete application configuration
 */
export interface AppConfig {
  version: number;
  providers: Record<string, ProviderConfigStorage>;
  global: GlobalConfig;
}

/**
 * Encrypted data format
 */
export interface EncryptedData {
  version: number;
  algorithm: string;
  salt: string;
  iv: string;
  authTag: string;
  data: string;
}

/**
 * Encryption configuration
 */
export interface EncryptionConfig {
  algorithm: string;
  iterations: number;
  keyLength: number;
  saltLength: number;
  ivLength: number;
  authTagLength: number;
}

/**
 * Default encryption configuration
 */
export const DEFAULT_ENCRYPTION_CONFIG: EncryptionConfig = {
  algorithm: 'aes-256-gcm',
  iterations: 100000,
  keyLength: 32, // 256 bits
  saltLength: 16,
  ivLength: 12, // GCM standard
  authTagLength: 16, // GCM standard
};

/**
 * Default global configuration
 */
export const DEFAULT_GLOBAL_CONFIG: GlobalConfig = {
  checkInterval: 300, // 5 minutes
  logLevel: 'info',
};

/**
 * Create empty configuration
 */
export function createEmptyConfig(): AppConfig {
  return {
    version: 1,
    providers: {},
    global: { ...DEFAULT_GLOBAL_CONFIG },
  };
}
