/**
 * Zhipu AI (智谱) Provider Implementation
 *
 * Provides integration with Zhipu AI's API including:
 * - API key validation and rotation
 * - Usage tracking and quota management
 * - Support for GLM models with streaming and function calling
 *
 * @example
 * ```typescript
 * import { ZhipuProvider } from './providers/zhipu.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new ZhipuProvider(storage);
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
 * @see {@link https://open.bigmodel.cn/dev/api | Zhipu AI Documentation}
 * @see {@link https://open.bigmodel.cn | API Base URL}
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

/**
 * Zhipu AI (智谱) API provider for GLM models.
 * Extends BaseProvider to implement Zhipu-specific key validation and quota management.
 *
 * @class ZhipuProvider
 * @extends {BaseProvider}
 *
 * @example
 * ```typescript
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new ZhipuProvider(storage);
 * ```
 */
export class ZhipuProvider extends BaseProvider {
  /**
   * Creates a new Zhipu AI provider instance.
   *
   * @param {SecureStorage} storage - The secure storage instance for persisting API keys
   *
   * @example
   * ```typescript
   * const storage = new SecureStorage();
   * await storage.init();
   * const provider = new ZhipuProvider(storage);
   * ```
   */
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'zhipu',
      displayName: 'Zhipu AI (智谱)',
      baseUrl: 'https://open.bigmodel.cn',
      documentation: 'https://open.bigmodel.cn/dev/api',
      defaultModel: 'glm-4-flash',
      supportedFeatures: [
        'streaming',
        'function-calling',
      ],
    };
    super('zhipu', storage, info);
  }

  /**
   * Validates a Zhipu AI API key by listing available models.
   *
   * Uses the Models API endpoint to verify the key.
   * Returns true if the request succeeds (200 OK), false otherwise.
   *
   * @param {string} key - The Zhipu AI API key to validate
   * @returns {Promise<boolean>} True if the key is valid, false otherwise
   *
   * @example
   * ```typescript
   * const provider = new ZhipuProvider(storage);
   * const isValid = await provider.validateKey('your-api-key');
   * console.log(isValid); // true or false
   * ```
   *
   * @remarks
   * - Queries /api/paas/v4/models endpoint
   * - Returns true for 200 OK response
   * - Returns false on network errors or other exceptions
   */
  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://open.bigmodel.cn/api/paas/v4/models', {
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
   * Gets the default quota limit for Zhipu AI API.
   *
   * Returns the default token quota for Zhipu's API.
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
   * - GLM-4 and other models may have different rate limits
   */
  protected getDefaultQuota(): number {
    return 1000000; // 1M tokens
  }
}
