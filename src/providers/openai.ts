/**
 * OpenAI Provider Implementation
 *
 * Provides integration with OpenAI's API including:
 * - API key validation and rotation
 * - Usage tracking and quota management
 * - Support for GPT models with streaming, function calling, and vision
 *
 * @example
 * ```typescript
 * import { OpenAIProvider } from './providers/openai.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new OpenAIProvider(storage);
 * await provider.loadFromStorage();
 *
 * // Validate a key
 * const isValid = await provider.validateKey('sk-proj-...');
 *
 * // Add a new key
 * await provider.addKey('sk-proj-...', 100);
 *
 * // Get current usage
 * const currentKey = provider.getCurrentKey();
 * const usage = await provider.getUsage(currentKey.value);
 * ```
 *
 * @see {@link https://platform.openai.com/docs | OpenAI Documentation}
 * @see {@link https://api.openai.com | API Base URL}
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

/**
 * OpenAI API provider for GPT models.
 * Extends BaseProvider to implement OpenAI-specific key validation and quota management.
 *
 * @class OpenAIProvider
 * @extends {BaseProvider}
 *
 * @example
 * ```typescript
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new OpenAIProvider(storage);
 * ```
 */
export class OpenAIProvider extends BaseProvider {
  /**
   * Creates a new OpenAI provider instance.
   *
   * @param {SecureStorage} storage - The secure storage instance for persisting API keys
   *
   * @example
   * ```typescript
   * const storage = new SecureStorage();
   * await storage.init();
   * const provider = new OpenAIProvider(storage);
   * ```
   */
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'openai',
      displayName: 'OpenAI',
      baseUrl: 'https://api.openai.com',
      documentation: 'https://platform.openai.com/docs',
      defaultModel: 'gpt-4o',
      supportedFeatures: [
        'streaming',
        'function-calling',
        'vision',
        'image-input',
        'batch-requests',
      ],
    };
    super('openai', storage, info);
  }

  /**
   * Validates an OpenAI API key by listing available models.
   *
   * Uses the Models API endpoint to verify the key.
   * Returns true if the request succeeds (200 OK), false otherwise.
   *
   * @param {string} key - The OpenAI API key to validate (format: sk-proj-... or sk-...)
   * @returns {Promise<boolean>} True if the key is valid, false otherwise
   *
   * @example
   * ```typescript
   * const provider = new OpenAIProvider(storage);
   * const isValid = await provider.validateKey('sk-proj-...');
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
      const response = await fetch('https://api.openai.com/v1/models', {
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
   * Gets the default quota limit for OpenAI API.
   *
   * Returns the default request quota for OpenAI's free tier.
   * Actual quotas may vary based on the account tier and model.
   *
   * @protected
   * @returns {number} The default quota in requests (10,000)
   *
   * @example
   * ```typescript
   * const quota = provider.getDefaultQuota();
   * console.log(quota); // 10000
   * ```
   *
   * @remarks
   * - Free tier: 10K requests per day
   * - Pay-as-you-go tier: varies by model usage
   * - Different models may have different rate limits
   */
  protected getDefaultQuota(): number {
    return 10000; // Free tier: 10K requests per day
  }
}
