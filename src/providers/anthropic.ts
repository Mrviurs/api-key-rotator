/**
 * Anthropic (Claude) Provider Implementation
 *
 * Provides integration with Anthropic's Claude API including:
 * - API key validation and rotation
 * - Usage tracking and quota management
 * - Support for streaming, function calling, and vision features
 *
 * @example
 * ```typescript
 * import { AnthropicProvider } from './providers/anthropic.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new AnthropicProvider(storage);
 * await provider.loadFromStorage();
 *
 * // Validate a key
 * const isValid = await provider.validateKey('sk-ant-...');
 *
 * // Add a new key
 * await provider.addKey('sk-ant-...', 100);
 *
 * // Get current usage
 * const currentKey = provider.getCurrentKey();
 * const usage = await provider.getUsage(currentKey.value);
 * ```
 *
 * @see {@link https://docs.anthropic.com | Anthropic Documentation}
 * @see {@link https://api.anthropic.com | API Base URL}
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

/**
 * Anthropic API provider for Claude models.
 * Extends BaseProvider to implement Anthropic-specific key validation and quota management.
 *
 * @class AnthropicProvider
 * @extends {BaseProvider}
 *
 * @example
 * ```typescript
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new AnthropicProvider(storage);
 * ```
 */
export class AnthropicProvider extends BaseProvider {
  /**
   * Creates a new Anthropic provider instance.
   *
   * @param {SecureStorage} storage - The secure storage instance for persisting API keys
   *
   * @example
   * ```typescript
   * const storage = new SecureStorage();
   * await storage.init();
   * const provider = new AnthropicProvider(storage);
   * ```
   */
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'anthropic',
      displayName: 'Anthropic (Claude)',
      baseUrl: 'https://api.anthropic.com',
      documentation: 'https://docs.anthropic.com',
      defaultModel: 'claude-3-5-sonnet-20241022',
      supportedFeatures: [
        'streaming',
        'function-calling',
        'vision',
        'batch-requests',
      ],
    };
    super('anthropic', storage, info);
  }

  /**
   * Validates an Anthropic API key by making a minimal API request.
   *
   * Uses the Messages API endpoint with a minimal payload to verify the key.
   * Returns true if the key is valid (any response except 401), false otherwise.
   *
   * @param {string} key - The Anthropic API key to validate (format: sk-ant-...)
   * @returns {Promise<boolean>} True if the key is valid, false otherwise
   *
   * @example
   * ```typescript
   * const provider = new AnthropicProvider(storage);
   * const isValid = await provider.validateKey('sk-ant-api03-...');
   * console.log(isValid); // true or false
   * ```
   *
   * @remarks
   * - Sends a minimal message to /v1/messages endpoint
   * - Uses claude-3-5-sonnet-20241022 model for validation
   * - Accepts any response except 401 (Unauthorized) as valid
   * - Returns false on network errors or other exceptions
   */
  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 1,
          messages: [{ role: 'user', content: 'test' }],
        }),
      });

      return response.status !== 401;
    } catch {
      return false;
    }
  }

  /**
   * Gets the default quota limit for Anthropic API.
   *
   * Returns the default token quota for Anthropic's paid tier.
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
   * - Default tier: 1M tokens
   * - Actual usage depends on account tier and billing
   * - Quota resets monthly for paid tiers
   */
  protected getDefaultQuota(): number {
    // Anthropic's default tier limit
    return 1000000; // 1M tokens
  }
}
