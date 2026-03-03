/**
 * Unit tests for cross-platform path management
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import {
  getConfigDir,
  ensureConfigDir,
  getConfigFilePath,
  getDataFilePath,
  getLogFilePath,
  configExists,
} from '../paths.js';

describe('Path Management', () => {
  let tempDir: string;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(async () => {
    // Create temporary directory for tests
    tempDir = path.join(os.tmpdir(), `api-key-rotator-test-${Date.now()}`);
    await fs.mkdir(tempDir, { recursive: true });

    // Save original environment
    originalEnv = { ...process.env };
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

  describe('getConfigDir', () => {
    it('should return correct path on macOS', () => {
      Object.defineProperty(process, 'platform', { value: 'darwin' });
      process.env.HOME = tempDir;

      const configDir = getConfigDir();
      const expected = path.join(tempDir, 'Library', 'Application Support', 'api-key-rotator');

      expect(configDir).toBe(expected);
    });

    it('should return correct path on Windows', () => {
      Object.defineProperty(process, 'platform', { value: 'win32' });
      process.env.APPDATA = tempDir;

      const configDir = getConfigDir();
      const expected = path.join(tempDir, 'api-key-rotator');

      expect(configDir).toBe(expected);
    });

    it('should return correct path on Linux', () => {
      Object.defineProperty(process, 'platform', { value: 'linux' });
      process.env.XDG_CONFIG_HOME = tempDir;

      const configDir = getConfigDir();
      const expected = path.join(tempDir, 'api-key-rotator');

      expect(configDir).toBe(expected);
    });

    it('should use default XDG path on Linux when XDG_CONFIG_HOME is not set', () => {
      Object.defineProperty(process, 'platform', { value: 'linux' });
      delete process.env.XDG_CONFIG_HOME;
      process.env.HOME = tempDir;

      const configDir = getConfigDir();
      const expected = path.join(tempDir, '.config', 'api-key-rotator');

      expect(configDir).toBe(expected);
    });

    it('should return correct path on other Unix-like systems', () => {
      Object.defineProperty(process, 'platform', { value: 'freebsd' });
      process.env.XDG_CONFIG_HOME = tempDir;

      const configDir = getConfigDir();
      const expected = path.join(tempDir, 'api-key-rotator');

      expect(configDir).toBe(expected);
    });
  });

  describe('ensureConfigDir', () => {
    it('should create directory if it does not exist', async () => {
      Object.defineProperty(process, 'platform', { value: 'linux' });
      process.env.XDG_CONFIG_HOME = tempDir;

      const configDir = await ensureConfigDir();

      await fs.access(configDir);
      expect(configDir).toContain('api-key-rotator');
    });

    it('should not throw if directory already exists', async () => {
      Object.defineProperty(process, 'platform', { value: 'linux' });
      process.env.XDG_CONFIG_HOME = tempDir;

      await ensureConfigDir();
      await expect(ensureConfigDir()).resolves.not.toThrow();
    });

    it('should create nested directories', async () => {
      Object.defineProperty(process, 'platform', { value: 'darwin' });
      process.env.HOME = tempDir;

      const configDir = await ensureConfigDir();
      const exists = await fs.access(configDir).then(() => true).catch(() => false);

      expect(exists).toBe(true);
    });
  });

  describe('File paths', () => {
    beforeEach(() => {
      Object.defineProperty(process, 'platform', { value: 'linux' });
      process.env.XDG_CONFIG_HOME = tempDir;
    });

    it('should return correct config file path', () => {
      const configPath = getConfigFilePath();
      const expected = path.join(tempDir, 'api-key-rotator', 'config.json');

      expect(configPath).toBe(expected);
    });

    it('should return correct data file path', () => {
      const dataPath = getDataFilePath();
      const expected = path.join(tempDir, 'api-key-rotator', 'data.enc');

      expect(dataPath).toBe(expected);
    });

    it('should return correct log file path', () => {
      const logPath = getLogFilePath();
      const expected = path.join(tempDir, 'api-key-rotator', 'rotator.log');

      expect(logPath).toBe(expected);
    });
  });

  describe('configExists', () => {
    beforeEach(() => {
      Object.defineProperty(process, 'platform', { value: 'linux' });
      process.env.XDG_CONFIG_HOME = tempDir;
    });

    it('should return false when config does not exist', async () => {
      const exists = await configExists();
      expect(exists).toBe(false);
    });

    it('should return true when config exists', async () => {
      await ensureConfigDir();
      await fs.writeFile(getDataFilePath(), 'test');

      const exists = await configExists();
      expect(exists).toBe(true);
    });
  });
});
