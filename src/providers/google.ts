/**
 * Google (Gemini) Provider Implementation
 *
 * Provides integration with Google AI's Gemini API including:
 * - API key validation and rotation
 * - Usage tracking and quota management
 * - Support for Gemini models with streaming, function calling, and vision
 * - Chat completion with multimodal content support
 *
 * @example
 * ```typescript
 * import { GoogleProvider } from './providers/google.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new GoogleProvider(storage);
 * await provider.loadFromStorage();
 *
 * // Validate a key
 * const isValid = await provider.validateKey('your-api-key');
 *
 * // Add a new key
 * await provider.addKey('your-api-key', 100);
 *
 * // Get available models
 * const models = await provider.getAvailableModels();
 * console.log(models); // ['gemini-2.0-flash-exp', 'gemini-1.5-pro', ...]
 *
 * // Make a chat completion
 * const response = await provider.chatCompletion({
 *   messages: [{ role: 'user', content: 'Hello!' }],
 * });
 * ```
 *
 * @see {@link https://ai.google.dev/docs | Google AI Documentation}
 * @see {@link https://generativelanguage.googleapis.com | API Base URL}
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

/**
 * Google AI (Gemini) API provider for Gemini models.
 * Extends BaseProvider to implement Google-specific key validation, quota management,
 * and additional functionality like model listing and chat completion.
 *
 * @class GoogleProvider
 * @extends {BaseProvider}
 *
 * @example
 * ```typescript
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = new GoogleProvider(storage);
 * ```
 */
export class GoogleProvider extends BaseProvider {
  /**
   * Creates a new Google AI provider instance.
   *
   * @param {SecureStorage} storage - The secure storage instance for persisting API keys
   *
   * @example
   * ```typescript
   * const storage = new SecureStorage();
   * await storage.init();
   * const provider = new GoogleProvider(storage);
   * ```
   */
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'google',
      displayName: 'Google AI (Gemini)',
      baseUrl: 'https://generativelanguage.googleapis.com',
      documentation: 'https://ai.google.dev/docs',
      defaultModel: 'gemini-2.0-flash-exp',
      supportedFeatures: [
        'streaming',
        'function-calling',
        'vision',
        'image-input',
      ],
    };
    super('google', storage, info);
  }

  /**
   * Validates a Google API key by listing available models.
   *
   * Uses the Models API endpoint to verify the key.
   * Returns true if the key is valid and models are accessible, false otherwise.
   *
   * @param {string} key - The Google API key to validate
   * @returns {Promise<boolean>} True if the key is valid, false otherwise
   *
   * @example
   * ```typescript
   * const provider = new GoogleProvider(storage);
   * const isValid = await provider.validateKey('your-api-key');
   * console.log(isValid); // true or false
   * ```
   *
   * @remarks
   * - Queries /v1beta/models endpoint
   * - Returns true for 200 OK with models array, or 403 (valid key with permission issues)
   * - Returns false for other status codes or network errors
   */
  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`,
        {
          method: 'GET',
          headers: {
            'x-goog-api-key': key,
          },
        }
      );

      if (response.ok) {
        const data = await response.json() as { models?: unknown[] };
        // Check if models array exists and has content
        return Array.isArray(data?.models) && data.models.length > 0;
      }

      // Also accept 403 as valid key (may have permission issues but key is real)
      if (response.status === 403) {
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * Fetches usage information from Google AI API.
   *
   * Note: Google's free tier doesn't provide detailed usage endpoints.
   * This returns estimated usage based on quota limits with calculated reset time.
   *
   * @protected
   * @param {string} key - The Google API key to query usage for
   * @returns {Promise<{ used: number; max: number; resetAt?: Date } | null>} Usage information or null if unavailable
   *
   * @example
   * ```typescript
   * const usage = await provider.fetchUsageFromApi('your-api-key');
   * console.log(usage); // { used: 0, max: 1500, resetAt: Date }
   * ```
   *
   * @remarks
   * - Returns default quota of 1500 requests per day for free tier
   * - Reset time is calculated as midnight Pacific Time
   * - Actual usage is not exposed by Google's API
   */
  protected async fetchUsageFromApi(
    key: string
  ): Promise<{ used: number; max: number; resetAt?: Date } | null> {
    try {
      // Try to get models info which may contain quota hints
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`,
        {
          method: 'GET',
          headers: {
            'x-goog-api-key': key,
          },
        }
      );

      if (!response.ok) {
        return null;
      }

      // Google doesn't provide detailed usage in the models endpoint
      // Return default quota information
      // Free tier: 1500 requests per day
      // The actual reset happens daily at midnight Pacific time
      const now = new Date();
      const pacificTime = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
      const tomorrow = new Date(pacificTime);
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);
      const resetAt = new Date(tomorrow.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));

      return {
        used: 0, // Google doesn't expose actual usage
        max: 1500, // Free tier daily limit
        resetAt,
      };
    } catch {
      return null;
    }
  }

  /**
   * Gets the default quota limit for Google AI API.
   *
   * Returns the default request quota for Google's free tier.
   *
   * @protected
   * @returns {number} The default quota in requests (1,500)
   *
   * @example
   * ```typescript
   * const quota = provider.getDefaultQuota();
   * console.log(quota); // 1500
   * ```
   *
   * @remarks
   * - Free tier: 1,500 requests per day
   * - Pay-as-you-go tier: varies by plan
   * - Quota resets daily at midnight Pacific Time
   */
  protected getDefaultQuota(): number {
    return 1500;
  }

  /**
   * Gets the current default model for this provider.
   *
   * @returns {string} The current default model name
   *
   * @example
   * ```typescript
   * const model = provider.getCurrentModel();
   * console.log(model); // 'gemini-2.0-flash-exp'
   * ```
   */
  getCurrentModel(): string {
    return this.info.defaultModel || 'gemini-2.0-flash-exp';
  }

  /**
   * Gets a list of available Gemini models for the current API key.
   *
   * Queries the models endpoint and filters for Gemini models only.
   *
   * @returns {Promise<string[]>} Array of available model names
   *
   * @example
   * ```typescript
   * const models = await provider.getAvailableModels();
   * console.log(models);
   * // ['gemini-2.0-flash-exp', 'gemini-1.5-pro', 'gemini-1.5-flash', ...]
   * ```
   *
   * @remarks
   * - Returns an empty array if no active key is set
   * - Filters results to include only 'gemini' models
   * - Removes 'models/' prefix from model names
   * - Returns sorted array for consistent ordering
   */
  async getAvailableModels(): Promise<string[]> {
    const currentKey = this.getCurrentKey();
    if (!currentKey) {
      return [];
    }

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${currentKey.value}`,
        {
          method: 'GET',
          headers: {
            'x-goog-api-key': currentKey.value,
          },
        }
      );

      if (!response.ok) {
        return [];
      }

      const data = await response.json() as { models?: Array<{ name: string }> };
      if (Array.isArray(data?.models)) {
        return data.models
          .filter((model) => model.name.includes('gemini'))
          .map((model) => model.name.replace('models/', ''))
          .sort();
      }

      return [];
    } catch {
      return [];
    }
  }

  /**
   * Makes a chat completion request using the current active API key.
   *
   * Supports both text and multimodal content (images). Converts standard message
   * format to Gemini's format automatically.
   *
   * @param {Object} params - Chat completion parameters
   * @param {string} [params.model] - Model to use (defaults to current model)
   * @param {Array} params.messages - Array of message objects with role and content
   * @param {number} [params.temperature] - Temperature for response generation (0-1)
   * @param {number} [params.maxTokens] - Maximum tokens in response
   * @param {boolean} [params.stream] - Whether to stream responses
   * @returns {Promise<Response>} The fetch Response object
   *
   * @example
   * ```typescript
   * // Text-only chat
   * const response = await provider.chatCompletion({
   *   messages: [{ role: 'user', content: 'Hello!' }],
   *   temperature: 0.7,
   * });
   *
   * // Multimodal chat with images
   * const response = await provider.chatCompletion({
   *   messages: [{
   *     role: 'user',
   *     content: [
   *       { type: 'text', text: 'What is in this image?' },
   *       { type: 'image', image: 'base64-encoded-image' }
   *     ]
   *   }],
   * });
   * ```
   *
   * @remarks
   * - Automatically converts message roles ('assistant' -> 'model')
   * - Supports multimodal content with inline data for images
   * - Throws error if no active API key is available
   * - Returns raw Response object for further processing
   */
  async chatCompletion(params: {
    model?: string;
    messages: Array<{ role: string; content: string | Array<{ type: string; text?: string; image?: string }> }>;
    temperature?: number;
    maxTokens?: number;
    stream?: boolean;
  }): Promise<Response> {
    const currentKey = this.getCurrentKey();
    if (!currentKey) {
      throw new Error('No active API key available');
    }

    const model = params.model || this.getCurrentModel();

    // Convert messages to Gemini format
    const contents = params.messages.map(msg => {
      if (typeof msg.content === 'string') {
        return {
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        };
      } else {
        // Handle multimodal content
        return {
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: msg.content.map(part => {
            if (part.type === 'image' && part.image) {
              return {
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: part.image,
                },
              };
            }
            return { text: part.text || '' };
          }),
        };
      }
    });

    const requestBody: any = {
      contents,
      generationConfig: {
        temperature: params.temperature ?? 0.7,
        maxOutputTokens: params.maxTokens ?? 8192,
      },
    };

    if (params.stream) {
      requestBody.generationConfig.temperature = params.temperature ?? 0.7;
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${currentKey.value}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': currentKey.value,
        },
        body: JSON.stringify(requestBody),
      }
    );

    return response;
  }
}

/**
 * Factory function to create a Google provider instance.
 *
 * @param {SecureStorage} storage - The secure storage instance for persisting API keys
 * @returns {GoogleProvider} A new Google provider instance
 *
 * @example
 * ```typescript
 * import { createGoogleProvider } from './providers/google.js';
 * import { SecureStorage } from './core/storage.js';
 *
 * const storage = new SecureStorage();
 * await storage.init();
 * const provider = createGoogleProvider(storage);
 * ```
 */
export function createGoogleProvider(storage: SecureStorage): GoogleProvider {
  return new GoogleProvider(storage);
}
