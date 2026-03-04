/**
 * Moonshot AI (Kimi) Provider Implementation
 *
 * Provides integration with Moonshot AI's API including:
 * - API key validation and rotation
 * - Usage tracking and quota management
 * - Support for Kimi models with streaming and function calling
 *
 * @example
 * ```typescript
 * import { MoonshotProvider } from './providers/moonshot.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new MoonshotProvider(storage);
 * await provider.loadFromStorage();
 *
 * // Validate a key
 * const isValid = await provider.validateKey('your-api-key');
 *
 * // Add a new key
 * await provider.addKey('your-api-key', 100);
 *
 * // Get current usage
 * const currentKey = provider.getCurrentKey();
 * const usage = await provider.getUsage(currentKey.value);
 * ```
 *
 * @see {@link https://platform.moonshot.cn/docs | Moonshot Documentation}
 * @see {@link https://api.moonshot.cn | API Base URL}
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

/**
 * Moonshot AI (Kimi) API provider for Moonshot models.
 * Extends BaseProvider to implement Moonshot-specific key validation and quota management.
 *
 * @class MoonshotProvider
 * @extends {BaseProvider}
 *
 * @example
 * ```typescript
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new MoonshotProvider(storage);
 * ```
 */
export class MoonshotProvider extends BaseProvider {
  /**
   * Creates a new Moonshot AI provider instance.
   *
   * @param {SecureStorage} storage - The secure storage instance for persisting API keys
   *
   * @example
   * ```typescript
   * const storage = new SecureStorage();
   * await storage.init();
   * const provider = new MoonshotProvider(storage);
   * ```
   */
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'moonshot',
      displayName: 'Moonshot AI (Kimi)',
      baseUrl: 'https://api.moonshot.cn',
      documentation: 'https://platform.moonshot.cn/docs',
      defaultModel: 'kimi-k2-0905-preview',
      supportedFeatures: [
        'streaming',
        'function-calling',
      ],
    };
    super('moonshot', storage, info);
  }

  /**
   * Validates a Moonshot AI API key by listing available models.
   *
   * Uses the Models API endpoint to verify the key.
   * Returns true if the request succeeds (200 OK), false otherwise.
   *
   * @param {string} key - The Moonshot AI API key to validate
   * @returns {Promise<boolean>} True if the key is valid, false otherwise
   *
   * @example
   * ```typescript
   * const provider = new MoonshotProvider(storage);
   * const isValid = await provider.validateKey('your-api-key');
   * console.log(isValid); // true or false
   * ```
   *
   * @remarks
   * - Queries /v1/models endpoint
   * - Returns true for 200 OK response
   * - Returns false on network errors or other exceptions
   */
  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://api.moonshot.cn/v1/models', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${key}`,
        },
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Gets the default quota limit for Moonshot AI API.
   *
   * Returns the default token quota for Moonshot's API.
   * Actual quotas may vary based on the account tier.
   *
   * @protected
   * @returns {number} The default quota in tokens (1,000,000)
   *
   * @example
   * ```typescript
   * const quota = provider.getDefaultQuota();
   * console.log(quota); // 1000000
   * ```
   *
   * @remarks
   * - Default quota: 1M tokens
   * - Actual usage depends on account tier
   * - Kimi models may have different rate limits
   */
  protected getDefaultQuota(): number {
    return 1000000; // 1M tokens
  }
}
