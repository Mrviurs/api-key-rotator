/**
 * Zhipu AI (智谱) Provider Implementation
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

export class ZhipuProvider extends BaseProvider {
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'zhipu',
      displayName: 'Zhipu AI (智谱)',
      baseUrl: 'https://open.bigmodel.cn',
      documentation: 'https://open.bigmodel.cn/dev/api',
      defaultModel: 'glm-4.7',
      supportedFeatures: [
        'streaming',
        'function-calling',
      ],
    };
    super('zhipu', storage, info);
  }

  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://open.bigmodel.cn/api/paas/v4/models', {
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
