/**
 * OpenAI Provider Implementation
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

export class OpenAIProvider extends BaseProvider {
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

  protected getDefaultQuota(): number {
    return 10000; // Free tier: 10K requests per day
  }
}
