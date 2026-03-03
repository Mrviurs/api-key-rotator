/**
 * Cohere Provider Implementation
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

export class CohereProvider extends BaseProvider {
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

  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://api.cohere.ai/v1/models', {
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
    return 1000000; // 1M tokens
  }
}
