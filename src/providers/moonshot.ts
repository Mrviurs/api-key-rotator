/**
 * Moonshot AI (Kimi) Provider Implementation
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

export class MoonshotProvider extends BaseProvider {
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'moonshot',
      displayName: 'Moonshot AI (Kimi)',
      baseUrl: 'https://api.moonshot.cn',
      documentation: 'https://platform.moonshot.cn/docs',
      defaultModel: 'moonshot-v1-8k',
      supportedFeatures: [
        'streaming',
        'function-calling',
      ],
    };
    super('moonshot', storage, info);
  }

  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://api.moonshot.cn/v1/models', {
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
