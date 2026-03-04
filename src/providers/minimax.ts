/**
 * MiniMax Provider Implementation
 *
 * Provides integration with MiniMax's API including:
 * - API key validation and rotation
 * - Usage tracking and quota management
 * - Support for MiniMax models with streaming and function calling
 *
 * @example
 * ```typescript
 * import { MiniMaxProvider } from './providers/minimax.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new MiniMaxProvider(storage);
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
 * @see {@link https://platform.minimax.com/document | MiniMax Documentation}
 * @see {@link https://api.minimaxi.com | API Base URL}
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

/**
 * MiniMax API provider for MiniMax models.
 * Extends BaseProvider to implement MiniMax-specific key validation and quota management.
 *
 * @class MiniMaxProvider
 * @extends {BaseProvider}
 *
 * @example
 * ```typescript
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new MiniMaxProvider(storage);
 * ```
 */
export class MiniMaxProvider extends BaseProvider {
  /**
   * Creates a new MiniMax provider instance.
   *
   * @param {SecureStorage} storage - The secure storage instance for persisting API keys
   *
   * @example
   * ```typescript
   * const storage = new SecureStorage();
   * await storage.init();
   * const provider = new MiniMaxProvider(storage);
   * ```
   */
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'minimax',
      displayName: 'MiniMax',
      baseUrl: 'https://api.minimaxi.com',
      documentation: 'https://platform.minimax.com/document',
      defaultModel: 'MiniMax-M1',
      supportedFeatures: [
        'streaming',
        'function-calling',
      ],
    };
    super('minimax', storage, info);
  }

  /**
   * Validates a MiniMax API key by making a minimal chat completion request.
   *
   * Uses the Chat Completion API endpoint with a minimal payload to verify the key.
   * Returns true if the key is valid (any response except 401), false otherwise.
   *
   * @param {string} key - The MiniMax API key to validate
   * @returns {Promise<boolean>} True if the key is valid, false otherwise
   *
   * @example
   * ```typescript
   * const provider = new MiniMaxProvider(storage);
   * const isValid = await provider.validateKey('your-api-key');
   * console.log(isValid); // true or false
   * ```
   *
   * @remarks
   * - Sends a minimal chat message to /v1/text/chatcompletion_v2 endpoint
   * - Uses MiniMax-M1 model for validation
   * - Accepts any response except 401 (Unauthorized) as valid
   * - Returns false on network errors or other exceptions
   */
  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://api.minimaxi.com/v1/text/chatcompletion_v2', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'MiniMax-M1',
          tokens_to_generate: 1,
          messages: [{ role: 'user', content: 'test' }],
        }),
      });

      return response.status !== 401;
    } catch {
      return false;
    }
  }

  /**
   * Gets the default quota limit for MiniMax API.
   *
   * Returns the default token quota for MiniMax's API.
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
   * - Different MiniMax models may have different rate limits
   */
  protected getDefaultQuota(): number {
    return 1000000; // 1M tokens
  }
}
