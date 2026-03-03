/**
 * Mistral AI Provider Implementation
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

export class MistralProvider extends BaseProvider {
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'mistral',
      displayName: 'Mistral AI',
      baseUrl: 'https://api.mistral.ai',
      documentation: 'https://docs.mistral.ai',
      defaultModel: 'mistral-large-latest',
      supportedFeatures: [
        'streaming',
        'function-calling',
        'batch-requests',
      ],
    };
    super('mistral', storage, info);
  }

  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://api.mistral.ai/v1/models', {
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
