/**
 * MiniMax Provider Implementation
 */

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

export class MiniMaxProvider extends BaseProvider {
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'minimax',
      displayName: 'MiniMax',
      baseUrl: 'https://api.minimax.chat',
      documentation: 'https://platform.minimax.com/document',
      defaultModel: 'abab5.5-chat',
      supportedFeatures: [
        'streaming',
        'function-calling',
      ],
    };
    super('minimax', storage, info);
  }

  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://api.minimax.chat/v1/text/chatcompletion_v2?GroupId=' + key, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'abab5.5-chat',
          tokens_to_generate: 1,
          messages: [{ role: 'user', content: 'test' }],
        }),
      });

      return response.status !== 401;
    } catch {
      return false;
    }
  }

  protected getDefaultQuota(): number {
    return 1000000; // 1M tokens
  }
}
