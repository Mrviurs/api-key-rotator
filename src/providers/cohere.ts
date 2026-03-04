/**
 * Cohere Provider Implementation
 *
 * Provides integration with Cohere's API including:
 * - API key validation and rotation
 * - Usage tracking and quota management
 * - Support for Command models with streaming and function calling
 *
 * @example
 * ```typescript
 * import { CohereProvider } from './providers/cohere.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new CohereProvider(storage);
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
 * @see {@link https://docs.cohere.com | Cohere Documentation}
 * @see {@link https://api.cohere.ai | API Base URL}
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

/**
 * Cohere API provider for Command models.
 * Extends BaseProvider to implement Cohere-specific key validation and quota management.
 *
 * @class CohereProvider
 * @extends {BaseProvider}
 *
 * @example
 * ```typescript
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new CohereProvider(storage);
 * ```
 */
export class CohereProvider extends BaseProvider {
  /**
   * Creates a new Cohere provider instance.
   *
   * @param {SecureStorage} storage - The secure storage instance for persisting API keys
   *
   * @example
   * ```typescript
   * const storage = new SecureStorage();
   * await storage.init();
   * const provider = new CohereProvider(storage);
   * ```
   */
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'cohere',
      displayName: 'Cohere',
      baseUrl: 'https://api.cohere.ai',
      documentation: 'https://docs.cohere.com',
      defaultModel: 'command-r-plus-08-2024',
      supportedFeatures: [
        'streaming',
        'function-calling',
        'batch-requests',
      ],
    };
    super('cohere', storage, info);
  }

  /**
   * Validates a Cohere API key by making a minimal chat request.
   *
   * Uses the Chat API endpoint with a minimal payload to verify the key.
   * Returns true if the key is valid (200 OK or 400 bad request), false otherwise.
   *
   * @param {string} key - The Cohere API key to validate
   * @returns {Promise<boolean>} True if the key is valid, false otherwise
   *
   * @example
   * ```typescript
   * const provider = new CohereProvider(storage);
   * const isValid = await provider.validateKey('your-api-key');
   * console.log(isValid); // true or false
   * ```
   *
   * @remarks
   * - Sends a minimal chat message to /v1/chat endpoint
   * - Uses command-r-plus-08-2024 model for validation
   * - Accepts 200 OK or 400 (key valid but request may have issues)
   * - Returns false on network errors or other exceptions
   */
  async validateKey(key: string): Promise<boolean> {
    try {
      // Use /v1/chat endpoint for validation (primary Cohere endpoint)
      const response = await fetch('https://api.cohere.ai/v1/chat', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'command-r-plus-08-2024',
          message: 'test',
          max_tokens: 1,
        }),
      });

      // Accept 200 OK or 400 (which means key is valid but request may have issues)
      return response.ok || response.status === 400;
    } catch {
      return false;
    }
  }

  /**
   * Gets the default quota limit for Cohere API.
   *
   * Returns the default token quota for Cohere's API.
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
