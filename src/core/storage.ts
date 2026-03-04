/**
 * Secure Storage for API Keys
 * Uses encryption to store API keys safely
 * Cross-platform support for macOS, Windows, and Linux
 *
 * This is an adapter that internally uses ConfigStore for encrypted storage
 * while maintaining backward compatibility with the existing SecureStorage interface.
 *
 * SECURITY: Encryption keys are derived from machine-specific data to provide
 * per-machine unique encryption. This is more secure than a hardcoded password
 * while maintaining non-interactive operation.
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync, scrypt } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import { hostname } from 'os';
import { getConfigDir, ensureConfigDir, secureFile } from '../config/paths.js';
import { ConfigStore } from '../config/store.js';

// Key file for encryption storage (separate from data file)
const KEY_FILE_NAME = '.key';
const WRAPPED_KEY_FILE_NAME = '.key.enc';
const KEY_SALT_FILE_NAME = '.key.salt';

// Derive a machine-specific password for ConfigStore encryption
// This provides per-machine unique encryption without requiring user input
function deriveMachineSpecificPassword(): string {
  const configDir = getConfigDir();
  const machineId = hostname() + configDir;
  // Use scrypt to derive a consistent password from machine-specific data
  const derived = scryptSync(machineId, 'api-key-rotator-salt', 32);
  return derived.toString('hex');
}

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
   * Get key file path (for backward compatibility migration)
   */
  private getKeyFilePath(): string {
    return join(getConfigDir(), KEY_FILE_NAME);
  }

  /**
   * Get wrapped key file path (encrypted key storage)
   */
  private getWrappedKeyFilePath(): string {
    return join(getConfigDir(), WRAPPED_KEY_FILE_NAME);
  }

  /**
   * Get key salt file path (for key encryption)
   */
  private getKeySaltFilePath(): string {
    return join(getConfigDir(), KEY_SALT_FILE_NAME);
  }

  /**
   * Load or create encryption key with proper wrapping
   * The key is encrypted using a machine-specific derived key
   */
  private async loadOrCreateKey(): Promise<void> {
    const wrappedKeyFile = this.getWrappedKeyFilePath();
    const saltFile = this.getKeySaltFilePath();

    try {
      // Try to load existing wrapped key
      const wrappedKeyData = await fs.readFile(wrappedKeyFile);
      const saltData = await fs.readFile(saltFile);

      // Derive wrapping key from machine-specific data
      const wrappingKey = await this.deriveWrappingKey(saltData);

      // Unwrap the encryption key
      const iv = saltData.slice(0, 12);
      const decipher = createDecipheriv('aes-256-gcm', wrappingKey, iv) as any;

      // Last 16 bytes are the auth tag (AES-256-GCM)
      const authTag = Buffer.from(wrappedKeyData.slice(-16));
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(wrappedKeyData.slice(0, -16), undefined, 'binary');
      decrypted += decipher.final('binary');

      this.encryptionKey = Buffer.from(decrypted, 'binary');
    } catch {
      // Try loading old plaintext key for migration
      try {
        const oldKeyFile = this.getKeyFilePath();
        const keyData = await fs.readFile(oldKeyFile);
        this.encryptionKey = Buffer.from(keyData);

        // Migrate to wrapped key format
        await this.wrapAndStoreKey();

        // Remove old plaintext key file
        await fs.unlink(oldKeyFile);
      } catch {
        // Create new encryption key
        this.encryptionKey = randomBytes(32);
        await this.wrapAndStoreKey();
      }
    }
  }

  /**
   * Wrap and store the encryption key securely
   */
  private async wrapAndStoreKey(): Promise<void> {
    if (!this.encryptionKey) {
      throw new Error('No encryption key to wrap');
    }

    const wrappedKeyFile = this.getWrappedKeyFilePath();
    const saltFile = this.getKeySaltFilePath();

    // Generate salt for key wrapping
    const salt = randomBytes(28); // 12 bytes for IV, rest for scrypt salt

    // Derive wrapping key from machine-specific data
    const wrappingKey = await this.deriveWrappingKey(salt);

    // Wrap the encryption key
    const iv = salt.slice(0, 12);
    const cipher = createCipheriv('aes-256-gcm', wrappingKey, iv) as any;

    let wrapped = cipher.update(this.encryptionKey, undefined, 'binary');
    wrapped += cipher.final('binary');

    const authTag = (cipher as any).getAuthTag();

    // Combine wrapped data with auth tag
    const wrappedBuffer = Buffer.concat([Buffer.from(wrapped, 'binary'), authTag]);

    // Store wrapped key and salt
    await fs.writeFile(wrappedKeyFile, wrappedBuffer);
    await fs.writeFile(saltFile, salt);

    // Secure the files
    await secureFile(wrappedKeyFile);
    await secureFile(saltFile);
  }

  /**
   * Derive a key wrapping key from machine-specific data
   */
  private async deriveWrappingKey(salt: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const machineId = hostname() + getConfigDir();
      scrypt(machineId, salt, 32, (err, derivedKey) => {
        if (err) {
          reject(err);
        } else {
          resolve(derivedKey);
        }
      });
    });
  }

  private async initConfigStore(): Promise<void> {
    if (!this.configStore) {
      // Use machine-specific password instead of hardcoded password
      const password = deriveMachineSpecificPassword();
      this.configStore = new ConfigStore(password);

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
