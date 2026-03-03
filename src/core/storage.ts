/**
 * Secure Storage for API Keys
 * Uses encryption to store API keys safely
 * Cross-platform support for macOS, Windows, and Linux
 *
 * This is an adapter that internally uses ConfigStore for encrypted storage
 * while maintaining backward compatibility with the existing SecureStorage interface.
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import { getConfigDir, ensureConfigDir, secureFile } from '../config/paths.js';
import { ConfigStore } from '../config/store.js';

// Key file for encryption storage (separate from data file)
const KEY_FILE_NAME = '.key';
const CONFIG_PASSWORD = 'api-key-rotator-internal';

export interface StoredConfig {
  providers: Record<string, unknown>;
  rotation: Record<string, unknown>;
  global: {
    proxy?: string;
    checkInterval: number;
    logLevel?: string;
  };
  version: string;
}

/**
 * SecureStorage - Adapter that uses ConfigStore internally
 * Maintains backward compatibility with Provider implementations
 */
export class SecureStorage {
  private encryptionKey?: Buffer;
  private configStore?: ConfigStore;

  /**
   * Initialize storage
   */
  async init(): Promise<void> {
    await ensureConfigDir();
    await this.loadOrCreateKey();
    await this.initConfigStore();
  }

  /**
   * Get configuration
   */
  getConfig(): StoredConfig {
    if (!this.configStore) {
      return {
        providers: {},
        rotation: {},
        global: { checkInterval: 300 },
        version: '1.0.0'
      };
    }

    const appConfig = this.configStore.getConfig();
    return {
      providers: appConfig.providers as Record<string, unknown>,
      rotation: appConfig.global as unknown as Record<string, unknown>,
      global: {
        proxy: appConfig.global.proxy,
        checkInterval: appConfig.global.checkInterval,
        logLevel: appConfig.global.logLevel,
      },
      version: appConfig.version.toString(),
    };
  }

  /**
   * Save configuration
   */
  async saveConfig(config: StoredConfig): Promise<void> {
    if (!this.configStore) {
      await this.initConfigStore();
    }

    if (this.configStore) {
      // Update the config store with the new configuration
      const appConfig = this.configStore.getConfig();
      appConfig.providers = config.providers as any;
      appConfig.global = {
        ...appConfig.global,
        proxy: config.global.proxy,
        checkInterval: config.global.checkInterval,
        logLevel: config.global.logLevel as 'debug' | 'info' | 'warn' | 'error' | undefined,
      };
      appConfig.version = parseInt(config.version, 10);

      await this.configStore.save();
    }
  }

  /**
   * Encrypt a value
   */
  encrypt(plaintext: string): { encrypted: string; iv: string; authTag: string } {
    if (!this.encryptionKey) {
      throw new Error('Encryption key not initialized');
    }

    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv) as any;

    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    return { encrypted, iv: iv.toString('hex'), authTag: authTag.toString('hex') };
  }

  /**
   * Decrypt a value
   */
  decrypt(encrypted: string, iv: string, authTag: string): string {
    if (!this.encryptionKey) {
      throw new Error('Encryption key not initialized');
    }

    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      Buffer.from(iv, 'hex')
    ) as any;
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Get key file path
   */
  private getKeyFilePath(): string {
    return join(getConfigDir(), KEY_FILE_NAME);
  }

  private async loadOrCreateKey(): Promise<void> {
    const keyFile = this.getKeyFilePath();
    try {
      const keyData = await fs.readFile(keyFile);
      this.encryptionKey = Buffer.from(keyData);
    } catch {
      // Create new encryption key
      this.encryptionKey = randomBytes(32);
      await fs.writeFile(keyFile, this.encryptionKey);
      await secureFile(keyFile);
    }
  }

  private async initConfigStore(): Promise<void> {
    if (!this.configStore) {
      this.configStore = new ConfigStore(CONFIG_PASSWORD);

      // First initialize the config store
      await this.configStore.init();

      // Check if config exists, if not create default
      const exists = await this.configFileExists();
      if (!exists) {
        const defaultConfig: StoredConfig = {
          providers: {},
          rotation: {},
          global: { checkInterval: 300 },
          version: '1.0.0'
        };
        await this.saveConfig(defaultConfig);
      }
    }
  }

  private async configFileExists(): Promise<boolean> {
    const { getDataFilePath } = await import('../config/paths.js');
    try {
      await fs.access(getDataFilePath());
      return true;
    } catch {
      return false;
    }
  }
}
