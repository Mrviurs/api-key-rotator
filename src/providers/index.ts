/**
 * Provider Registry and Factory
 *
 * Central registry for all AI service providers with factory methods for creating
 * provider instances. Supports built-in providers and custom provider registration.
 *
 * @example
 * ```typescript
 * import { ProviderFactory } from './providers/index.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 *
 * // List available providers
 * const providers = ProviderFactory.list();
 * console.log(providers); // ['anthropic', 'openai', 'google', ...]
 *
 * // Create a provider instance
 * const anthropic = ProviderFactory.create('anthropic', storage);
 * await anthropic.loadFromStorage();
 *
 * // Register a custom provider
 * ProviderFactory.register('custom', (storage) => new CustomProvider(storage));
 * ```
 *
 * @module providers/index
 */

import { Provider } from '../core/provider.js';
import { AnthropicProvider } from './anthropic.js';
import { OpenAIProvider } from './openai.js';
import { GoogleProvider } from './google.js';
import { CohereProvider } from './cohere.js';
import { MistralProvider } from './mistral.js';
import { ZhipuProvider } from './zhipu.js';
import { MoonshotProvider } from './moonshot.js';
import { MiniMaxProvider } from './minimax.js';
import { SecureStorage } from '../core/storage.js';

// Export all provider classes for direct import
export { AnthropicProvider, OpenAIProvider, GoogleProvider, CohereProvider, MistralProvider, ZhipuProvider, MoonshotProvider, MiniMaxProvider };
export type { Provider } from '../core/provider.js';

/**
 * Factory class for creating and managing AI service providers.
 *
 * Provides a centralized registry of all available providers with methods for
 * creating provider instances, listing available providers, and registering custom providers.
 *
 * @class ProviderFactory
 *
 * @example
 * ```typescript
 * // List all available providers
 * const providers = ProviderFactory.list();
 *
 * // Create a provider instance
 * const provider = ProviderFactory.create('anthropic', storage);
 *
 * // Register a custom provider
 * ProviderFactory.register('my-provider', (storage) => new MyProvider(storage));
 * ```
 */
export class ProviderFactory {
  /**
   * Internal registry mapping provider names to factory functions.
   *
   * @private
   * @static
   * @type {Map<string, (storage: SecureStorage) => Provider>}
   */
  private static providers = new Map<string, (storage: SecureStorage) => Provider>([
    ['anthropic', (storage) => new AnthropicProvider(storage)],
    ['openai', (storage) => new OpenAIProvider(storage)],
    ['google', (storage) => new GoogleProvider(storage)],
    ['cohere', (storage) => new CohereProvider(storage)],
    ['mistral', (storage) => new MistralProvider(storage)],
    ['zhipu', (storage) => new ZhipuProvider(storage)],
    ['moonshot', (storage) => new MoonshotProvider(storage)],
    ['minimax', (storage) => new MiniMaxProvider(storage)],
  ]);

  /**
   * Registers a custom provider factory function.
   *
   * Allows extending the rotator with additional AI service providers
   * not included in the built-in registry.
   *
   * @static
   * @param {string} name - Unique name for the provider (e.g., 'my-custom-provider')
   * @param {(storage: SecureStorage) => Provider} factory - Factory function that creates provider instances
   *
   * @example
   * ```typescript
   * class CustomProvider extends BaseProvider {
   *   constructor(storage: SecureStorage) {
   *     const info: ProviderInfo = {
   *       name: 'custom',
   *       displayName: 'Custom AI',
   *       baseUrl: 'https://api.custom.ai',
   *       documentation: 'https://docs.custom.ai',
   *       defaultModel: 'custom-model-v1',
   *       supportedFeatures: ['streaming'],
   *     };
   *     super('custom', storage, info);
   *   }
   *   // ... implement required methods
   * }
   *
   * ProviderFactory.register('custom', (storage) => new CustomProvider(storage));
   * const provider = ProviderFactory.create('custom', storage);
   * ```
   *
   * @remarks
   * - Provider names must be unique
   * - Registering a provider with an existing name will overwrite the previous one
   * - Factory functions receive a SecureStorage instance for persistence
   */
  static register(
    name: string,
    factory: (storage: SecureStorage) => Provider
  ): void {
    this.providers.set(name, factory);
  }

  /**
   * Creates a provider instance by name.
   *
   * Looks up the provider in the registry and creates a new instance
   * using the registered factory function.
   *
   * @static
   * @param {string} name - Name of the provider to create
   * @param {SecureStorage} storage - Secure storage instance for the provider
   * @returns {Provider} A new provider instance
   * @throws {Error} If the provider name is not found in the registry
   *
   * @example
   * ```typescript
   * const storage = new SecureStorage();
   * await storage.init();
   *
   * // Create Anthropic provider
   * const anthropic = ProviderFactory.create('anthropic', storage);
   * await anthropic.loadFromStorage();
   *
   * // Create OpenAI provider
   * const openai = ProviderFactory.create('openai', storage);
   * await openai.loadFromStorage();
   * ```
   *
   * @remarks
   * - Throws an error if the provider name is not registered
   * - Each call creates a new provider instance
   * - The returned provider must be initialized with loadFromStorage()
   */
  static create(name: string, storage: SecureStorage): Provider {
    const factory = this.providers.get(name);
    if (!factory) {
      throw new Error(`Unknown provider: ${name}`);
    }
    return factory(storage);
  }

  /**
   * Lists all registered provider names.
   *
   * Returns an array of all provider names currently registered in the factory,
   * including both built-in and custom registered providers.
   *
   * @static
   * @returns {string[]} Array of provider names
   *
   * @example
   * ```typescript
   * const providers = ProviderFactory.list();
   * console.log(providers);
   * // ['anthropic', 'openai', 'google', 'cohere', 'mistral', 'zhipu', 'moonshot', 'minimax']
   *
   * // After registering a custom provider
   * ProviderFactory.register('custom', (s) => new CustomProvider(s));
   * console.log(ProviderFactory.list());
   * // ['anthropic', 'openai', 'google', 'cohere', 'mistral', 'zhipu', 'moonshot', 'minimax', 'custom']
   * ```
   *
   * @remarks
   * - Returns a new array on each call
   * - Order is not guaranteed
   * - Includes all built-in and custom registered providers
   */
  static list(): string[] {
    return Array.from(this.providers.keys());
  }
}
