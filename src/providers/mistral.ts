/**
 * Mistral AI Provider Implementation
 *
 * Provides integration with Mistral AI's API including:
 * - API key validation and rotation
 * - Usage tracking and quota management
 * - Support for Mistral models with streaming and function calling
 *
 * @example
 * ```typescript
 * import { MistralProvider } from './providers/mistral.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new MistralProvider(storage);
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
 * @see {@link https://docs.mistral.ai | Mistral Documentation}
 * @see {@link https://api.mistral.ai | API Base URL}
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

/**
 * Mistral AI API provider for Mistral models.
 * Extends BaseProvider to implement Mistral-specific key validation and quota management.
 *
 * @class MistralProvider
 * @extends {BaseProvider}
 *
 * @example
 * ```typescript
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new MistralProvider(storage);
 * ```
 */
export class MistralProvider extends BaseProvider {
  /**
   * Creates a new Mistral AI provider instance.
   *
   * @param {SecureStorage} storage - The secure storage instance for persisting API keys
   *
   * @example
   * ```typescript
   * const storage = new SecureStorage();
   * await storage.init();
   * const provider = new MistralProvider(storage);
   * ```
   */
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'mistral',
      displayName: 'Mistral AI',
      baseUrl: 'https://api.mistral.ai',
      documentation: 'https://docs.mistral.ai',
      defaultModel: 'mistral-large-latest',
      supportedFeatures: [
        'streaming',
        'function-calling',
        'batch-requests',
      ],
    };
    super('mistral', storage, info);
  }

  /**
   * Validates a Mistral API key by listing available models.
   *
   * Uses the Models API endpoint to verify the key.
   * Returns true if the request succeeds (200 OK), false otherwise.
   *
   * @param {string} key - The Mistral API key to validate
   * @returns {Promise<boolean>} True if the key is valid, false otherwise
   *
   * @example
   * ```typescript
   * const provider = new MistralProvider(storage);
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
      const response = await fetch('https://api.mistral.ai/v1/models', {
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
   * Gets the default quota limit for Mistral AI API.
   *
   * Returns the default token quota for Mistral's API.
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
   * - Free tier has different limits than paid tiers
   */
  protected getDefaultQuota(): number {
    return 1000000; // 1M tokens
  }
}
