/**
 * Provider Registry and Factory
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

export { AnthropicProvider, OpenAIProvider, GoogleProvider, CohereProvider, MistralProvider, ZhipuProvider, MoonshotProvider, MiniMaxProvider };
export type { Provider } from '../core/provider.js';

export class ProviderFactory {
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
   * Register a custom provider
   */
  static register(
    name: string,
    factory: (storage: SecureStorage) => Provider
  ): void {
    this.providers.set(name, factory);
  }

  /**
   * Create a provider instance
   */
  static create(name: string, storage: SecureStorage): Provider {
    const factory = this.providers.get(name);
    if (!factory) {
      throw new Error(`Unknown provider: ${name}`);
    }
    return factory(storage);
  }

  /**
   * List all available providers
   */
  static list(): string[] {
    return Array.from(this.providers.keys());
  }
}
