/**
 * Anthropic (Claude) Provider Implementation
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

export class AnthropicProvider extends BaseProvider {
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'anthropic',
      displayName: 'Anthropic (Claude)',
      baseUrl: 'https://api.anthropic.com',
      documentation: 'https://docs.anthropic.com',
      defaultModel: 'claude-3-5-sonnet-20241022',
      supportedFeatures: [
        'streaming',
        'function-calling',
        'vision',
        'batch-requests',
      ],
    };
    super('anthropic', storage, info);
  }

  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: 'claude-3-haiku-20240307',
          max_tokens: 1,
          messages: [{ role: 'user', content: 'test' }],
        }),
      });

      return response.status !== 401;
    } catch {
      return false;
    }
  }

  protected getDefaultQuota(): number {
    // Anthropic's default tier limit
    return 1000000; // 1M tokens
  }
}
