/**
 * Unit tests for configuration store
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { ConfigStore, createConfigStore } from '../store.js';
import { createEmptyConfig } from '../types.js';

describe('ConfigStore', () => {
  let tempDir: string;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(async () => {
    // Create temporary directory for tests
    tempDir = path.join(os.tmpdir(), `api-key-rotator-test-${Date.now()}`);
    await fs.mkdir(tempDir, { recursive: true });

    // Mock environment variables
    originalEnv = { ...process.env };

    // Set up environment to use temp directory
    if (process.platform === 'win32') {
      process.env.APPDATA = tempDir;
    } else if (process.platform === 'darwin') {
      process.env.HOME = tempDir;
    } else {
      process.env.XDG_CONFIG_HOME = tempDir;
    }
  });

  afterEach(async () => {
    // Restore environment
    process.env = originalEnv;

    // Clean up temp directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('Initialization', () => {
    it('should create empty config if none exists', async () => {
      const store = await createConfigStore('test-password');

      const config = store.getConfig();
      expect(config.version).toBe(1);
      expect(Object.keys(config.providers)).toHaveLength(0);
      expect(config.global.checkInterval).toBe(300);
    });

    it('should load existing config', async () => {
      const store1 = await createConfigStore('password1');
      store1.updateGlobalConfig({ checkInterval: 600 });
      await store1.save();

      const store2 = await createConfigStore('password1');
      const config = store2.getConfig();

      expect(config.global.checkInterval).toBe(600);
    });
  });

  describe('Password Management', () => {
    it('should reject wrong password', async () => {
      const store = await createConfigStore('correct-password');
      await store.save();

      const store2 = new ConfigStore('wrong-password');
      await expect(store2.load()).rejects.toThrow();
    });

    it('should validate correct password', async () => {
      const store = await createConfigStore('test-password');
      await store.save();

      const isValid = await store.validatePassword();
      expect(isValid).toBe(true);
    });

    it('should invalidate wrong password', async () => {
      const store = new ConfigStore('test-password');
      await store.init();

      const store2 = new ConfigStore('wrong-password');
      const isValid = await store2.validatePassword();
      expect(isValid).toBe(false);
    });

    it('should change password', async () => {
      const store = await createConfigStore('old-password');
      await store.save();

      await store.changePassword('new-password');
      await store.save();

      const store2 = new ConfigStore('new-password');
      await expect(store2.load()).resolves.not.toThrow();

      const store3 = new ConfigStore('old-password');
      await expect(store3.load()).rejects.toThrow();
    });
  });

  describe('Global Configuration', () => {
    it('should get global config', async () => {
      const store = await createConfigStore('test-password');
      const globalConfig = store.getGlobalConfig();

      expect(globalConfig.checkInterval).toBe(300);
    });

    it('should update global config', async () => {
      const store = await createConfigStore('test-password');
      store.updateGlobalConfig({ checkInterval: 120, proxy: 'http://proxy.test' });

      const globalConfig = store.getGlobalConfig();
      expect(globalConfig.checkInterval).toBe(120);
      expect(globalConfig.proxy).toBe('http://proxy.test');
      expect(store.isDirty()).toBe(true);
    });
  });

  describe('Provider Configuration', () => {
    it('should set and get provider config', async () => {
      const store = await createConfigStore('test-password');

      store.setProviderConfig('anthropic', {
        keys: [],
        strategy: 'schedule',
        strategyParams: { scheduleInterval: 3600 },
      });

      const providerConfig = store.getProviderConfig('anthropic');
      expect(providerConfig?.strategy).toBe('schedule');
      expect(providerConfig?.strategyParams?.scheduleInterval).toBe(3600);
    });

    it('should check if provider exists', async () => {
      const store = await createConfigStore('test-password');

      expect(store.hasProvider('anthropic')).toBe(false);

      store.setProviderConfig('anthropic', {
        keys: [],
        strategy: 'schedule',
      });

      expect(store.hasProvider('anthropic')).toBe(true);
    });

    it('should remove provider config', async () => {
      const store = await createConfigStore('test-password');

      store.setProviderConfig('anthropic', {
        keys: [],
        strategy: 'schedule',
      });

      expect(store.hasProvider('anthropic')).toBe(true);

      const removed = store.removeProviderConfig('anthropic');
      expect(removed).toBe(true);
      expect(store.hasProvider('anthropic')).toBe(false);
    });

    it('should return false when removing non-existent provider', async () => {
      const store = await createConfigStore('test-password');
      const removed = store.removeProviderConfig('nonexistent');
      expect(removed).toBe(false);
    });

    it('should get all provider names', async () => {
      const store = await createConfigStore('test-password');

      store.setProviderConfig('anthropic', { keys: [], strategy: 'schedule' });
      store.setProviderConfig('openai', { keys: [], strategy: 'quota' });

      const names = store.getProviderNames();
      expect(names.sort()).toEqual(['anthropic', 'openai']);
    });
  });

  describe('Persistence', () => {
    it('should save and load configuration', async () => {
      const store1 = await createConfigStore('password');

      store1.updateGlobalConfig({ checkInterval: 900 });
      store1.setProviderConfig('test', {
        keys: [],
        strategy: 'manual',
      });

      await store1.save();

      const store2 = await createConfigStore('password');
      const config = store2.getConfig();

      expect(config.global.checkInterval).toBe(900);
      expect(config.providers.test?.strategy).toBe('manual');
    });

    it('should track dirty state', async () => {
      const store = await createConfigStore('password');
      expect(store.isDirty()).toBe(false);

      store.updateGlobalConfig({ checkInterval: 600 });
      expect(store.isDirty()).toBe(true);

      await store.save();
      expect(store.isDirty()).toBe(false);
    });

    it('should delete configuration', async () => {
      const store = await createConfigStore('password');
      await store.save();

      await store.delete();

      const store2 = new ConfigStore('password');
      await expect(store2.load()).rejects.toThrow();
    });
  });

  describe('Import/Export', () => {
    it('should export configuration as JSON', async () => {
      const store = await createConfigStore('password');
      store.updateGlobalConfig({ checkInterval: 600 });

      const exported = await store.export();
      const parsed = JSON.parse(exported);

      expect(parsed.global.checkInterval).toBe(600);
    });

    it('should import configuration from JSON', async () => {
      const store1 = await createConfigStore('password');

      const importData = JSON.stringify({
        version: 1,
        providers: {
          test: { keys: [], strategy: 'manual' },
        },
        global: { checkInterval: 900 },
      });

      await store1.import(importData);
      const config = store1.getConfig();

      expect(config.global.checkInterval).toBe(900);
      expect(config.providers.test?.strategy).toBe('manual');
      expect(store1.isDirty()).toBe(true);
    });

    it('should reject invalid import data', async () => {
      const store = await createConfigStore('password');

      await expect(store.import('invalid json')).rejects.toThrow();
      await expect(store.import('{"invalid": "structure"}')).rejects.toThrow();
    });
  });
});
