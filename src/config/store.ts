/**
 * Secure configuration storage for API Key Rotator
 * Provides encrypted storage with AES-256-GCM
 */

import * as fs from 'fs/promises';
import { AppConfig, ProviderConfigStorage, GlobalConfig, createEmptyConfig } from './types.js';
import {
  encrypt,
  decrypt,
} from './crypto.js';
import {
  getDataFilePath,
  ensureConfigDir,
  configExists,
  secureFile,
} from './paths.js';

/**
 * Configuration store with encrypted storage
 */
export class ConfigStore {
  private password: string;
  private configCache: AppConfig | null = null;
  private dirty: boolean = false;

  /**
   * Create a new configuration store
   * @param password Encryption password for securing the configuration
   */
  constructor(password: string) {
    this.password = password;
  }

  /**
   * Initialize the store - load existing config or create new one
   */
  async init(): Promise<void> {
    const exists = await configExists();

    if (exists) {
      await this.load();
    } else {
      this.configCache = createEmptyConfig();
      this.dirty = true;
    }
  }

  /**
   * Load configuration from encrypted storage
   */
  async load(): Promise<AppConfig> {
    const filePath = getDataFilePath();

    try {
      const encryptedData = await fs.readFile(filePath, 'utf-8');
      const decryptedJson = await decrypt(encryptedData, this.password);
      this.configCache = JSON.parse(decryptedJson) as AppConfig;
      this.dirty = false;
      return this.configCache;
    } catch (error) {
      if (error instanceof Error && error.message.includes('Decryption failed')) {
        throw new Error('Invalid password or corrupted data');
      }
      throw new Error(`Failed to load configuration: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Save configuration to encrypted storage
   */
  async save(): Promise<void> {
    if (!this.configCache) {
      throw new Error('No configuration to save');
    }

    try {
      // Ensure config directory exists
      await ensureConfigDir();

      // Serialize and encrypt
      const json = JSON.stringify(this.configCache, null, 2);
      const encryptedData = await encrypt(json, this.password);

      // Write to file
      const filePath = getDataFilePath();
      await fs.writeFile(filePath, encryptedData, 'utf-8');

      // Secure file permissions
      await secureFile(filePath);

      this.dirty = false;
    } catch (error) {
      throw new Error(`Failed to save configuration: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get the complete configuration
   */
  getConfig(): AppConfig {
    if (!this.configCache) {
      throw new Error('Configuration not loaded. Call init() first.');
    }
    return this.configCache;
  }

  /**
   * Get global configuration
   */
  getGlobalConfig(): GlobalConfig {
    return this.getConfig().global;
  }

  /**
   * Update global configuration
   */
  updateGlobalConfig(updates: Partial<GlobalConfig>): void {
    const config = this.getConfig();
    config.global = { ...config.global, ...updates };
    this.dirty = true;
  }

  /**
   * Get provider configuration
   */
  getProviderConfig(providerName: string): ProviderConfigStorage | undefined {
    return this.getConfig().providers[providerName];
  }

  /**
   * Set provider configuration
   */
  setProviderConfig(providerName: string, config: ProviderConfigStorage): void {
    const appConfig = this.getConfig();
    appConfig.providers[providerName] = config;
    this.dirty = true;
  }

  /**
   * Remove provider configuration
   */
  removeProviderConfig(providerName: string): boolean {
    const appConfig = this.getConfig();
    if (appConfig.providers[providerName]) {
      delete appConfig.providers[providerName];
      this.dirty = true;
      return true;
    }
    return false;
  }

  /**
   * Get all provider names
   */
  getProviderNames(): string[] {
    return Object.keys(this.getConfig().providers);
  }

  /**
   * Check if provider exists
   */
  hasProvider(providerName: string): boolean {
    return providerName in this.getConfig().providers;
  }

  /**
   * Check if there are unsaved changes
   */
  isDirty(): boolean {
    return this.dirty;
  }

  /**
   * Delete the configuration file
   */
  async delete(): Promise<void> {
    const filePath = getDataFilePath();
    try {
      await fs.unlink(filePath);
      this.configCache = null;
      this.dirty = false;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  /**
   * Export configuration (decrypted) for backup
   */
  async export(): Promise<string> {
    const config = this.getConfig();
    return JSON.stringify(config, null, 2);
  }

  /**
   * Import configuration from JSON
   */
  async import(jsonData: string): Promise<void> {
    try {
      const imported = JSON.parse(jsonData) as AppConfig;
      // Basic validation
      if (typeof imported.version !== 'number' || !imported.global) {
        throw new Error('Invalid configuration format');
      }
      this.configCache = imported;
      this.dirty = true;
    } catch (error) {
      throw new Error(`Failed to import configuration: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Change the encryption password
   */
  async changePassword(newPassword: string): Promise<void> {
    const oldPassword = this.password;
    this.password = newPassword;

    try {
      // Re-encrypt with new password
      await this.save();
    } catch (error) {
      // Restore old password if save fails
      this.password = oldPassword;
      throw error;
    }
  }

  /**
   * Validate the current password by attempting to load the config
   */
  async validatePassword(): Promise<boolean> {
    try {
      await this.load();
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Create a new configuration store and initialize it
 */
export async function createConfigStore(password: string): Promise<ConfigStore> {
  const store = new ConfigStore(password);
  await store.init();
  return store;
}
