/**
 * Google (Gemini) Provider Implementation
 * Supports Gemini API with key rotation and usage tracking
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

export class GoogleProvider extends BaseProvider {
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
   * Validate a Google API key
   * Uses the models list endpoint which requires authentication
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
   * Fetch usage information from Google AI API
   * Note: Google's free tier doesn't provide detailed usage endpoints
   * This returns estimated usage based on quota limits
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
   * Get default quota for Google AI
   * Free tier: 1500 requests per day
   * Pay-as-you-go tier: varies by plan
   */
  protected getDefaultQuota(): number {
    return 1500;
  }

  /**
   * Get the current model being used
   */
  getCurrentModel(): string {
    return this.info.defaultModel || 'gemini-2.0-flash-exp';
  }

  /**
   * Get available models for this provider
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
   * Make a chat completion request using the current active key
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
 * Factory function to create a Google provider
 */
export function createGoogleProvider(storage: SecureStorage): GoogleProvider {
  return new GoogleProvider(storage);
}
