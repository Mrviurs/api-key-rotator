/**
 * Daemon Mode for API Key Rotator
 * Provides background monitoring and automatic key rotation
 */

import { EventEmitter } from 'events';
import * as fs from 'fs/promises';
import { join } from 'path';
import { getLogFilePath } from '../config/paths.js';
import { ProviderFactory } from '../providers/index.js';
import { SecureStorage } from './storage.js';
import { RotatorEngine } from './rotator.js';

export interface DaemonConfig {
  checkInterval: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  providers: string[];
}

export interface DaemonStatus {
  running: boolean;
  uptime: number;
  lastCheck: Date | null;
  rotationsPerformed: number;
  rotationsFailed: number;
}

export interface RotationEvent {
  provider: string;
  success: boolean;
  previousKey?: string;
  newKey?: string;
  reason?: string;
  timestamp: Date;
}

/**
 * Logger for daemon mode
 */
class Logger {
  private logLevel: 'debug' | 'info' | 'warn' | 'error';
  private logFile: string;
  private buffer: string[] = [];
  private flushInterval: NodeJS.Timeout | null = null;
  private readonly BUFFER_SIZE = 50; // Flush after 50 messages
  private readonly FLUSH_MS = 100; // Or every 100ms

  constructor(logLevel: 'debug' | 'info' | 'warn' | 'error' = 'info') {
    this.logLevel = logLevel;
    this.logFile = getLogFilePath();

    // Start periodic flush
    this.startFlushInterval();
  }

  private startFlushInterval(): void {
    this.flushInterval = setInterval(() => {
      this.flush().catch(err => {
        console.error('Failed to flush log buffer:', err);
      });
    }, this.FLUSH_MS);
  }

  private async flush(): Promise<void> {
    if (this.buffer.length === 0) {
      return;
    }

    const toWrite = this.buffer.join('\n') + '\n';
    this.buffer = [];

    try {
      await fs.appendFile(this.logFile, toWrite);
    } catch (err) {
      console.error('Failed to write to log file:', err);
    }
  }

  async stop(): Promise<void> {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
    await this.flush();
  }

  private shouldLog(level: 'debug' | 'info' | 'warn' | 'error'): boolean {
    const levels = { debug: 0, info: 1, warn: 2, error: 3 };
    return levels[level] >= levels[this.logLevel];
  }

  private formatMessage(level: string, message: string): string {
    const timestamp = new Date().toISOString();
    return `[${timestamp}] [${level.toUpperCase()}] ${message}`;
  }

  async log(level: 'debug' | 'info' | 'warn' | 'error', message: string): Promise<void> {
    if (!this.shouldLog(level)) {
      return;
    }

    const formatted = this.formatMessage(level, message);
    console.log(formatted);

    // Add to buffer instead of immediate write
    this.buffer.push(formatted);

    // Flush if buffer is full
    if (this.buffer.length >= this.BUFFER_SIZE) {
      await this.flush();
    }
  }

  debug(message: string): Promise<void> {
    return this.log('debug', message);
  }

  info(message: string): Promise<void> {
    return this.log('info', message);
  }

  warn(message: string): Promise<void> {
    return this.log('warn', message);
  }

  error(message: string): Promise<void> {
    return this.log('error', message);
  }
}

/**
 * Daemon for automatic key rotation
 */
export class Daemon extends EventEmitter {
  private logger: Logger;
  private storage: SecureStorage;
  private rotator: RotatorEngine;
  private running = false;
  private intervalId?: NodeJS.Timeout;
  private startTime = Date.now();
  private rotationsPerformed = 0;
  private rotationsFailed = 0;
  private lastCheck: Date | null = null;

  constructor(storage: SecureStorage, config: Partial<DaemonConfig> = {}) {
    super();

    this.storage = storage;
    this.rotator = new RotatorEngine();
    this.logger = new Logger(config.logLevel || 'info');
  }

  /**
   * Start the daemon
   */
  async start(config: DaemonConfig): Promise<void> {
    if (this.running) {
      this.logger.warn('Daemon is already running');
      return;
    }

    this.running = true;
    this.startTime = Date.now();
    this.rotationsPerformed = 0;
    this.rotationsFailed = 0;

    await this.logger.info(`Starting API Key Rotator daemon (interval: ${config.checkInterval}s)`);
    await this.logger.info(`Monitoring providers: ${config.providers.join(', ') || 'all'}`);

    const intervalMs = config.checkInterval * 1000;

    this.intervalId = setInterval(async () => {
      await this.checkAndRotate(config.providers);
    }, intervalMs);

    // Initial check
    await this.checkAndRotate(config.providers);

    this.emit('started');
  }

  /**
   * Stop the daemon
   */
  async stop(): Promise<void> {
    if (!this.running) {
      this.logger.warn('Daemon is not running');
      return;
    }

    this.running = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
    }

    const uptime = Math.round((Date.now() - this.startTime) / 1000);
    await this.logger.info(`Daemon stopped. Uptime: ${uptime}s, Rotations: ${this.rotationsPerformed}, Failed: ${this.rotationsFailed}`);

    // Flush and stop the logger
    await this.logger.stop();

    this.emit('stopped');
  }

  /**
   * Get current daemon status
   */
  getStatus(): DaemonStatus {
    return {
      running: this.running,
      uptime: this.running ? Date.now() - this.startTime : 0,
      lastCheck: this.lastCheck,
      rotationsPerformed: this.rotationsPerformed,
      rotationsFailed: this.rotationsFailed,
    };
  }

  /**
   * Check and rotate keys for configured providers (public for once mode)
   */
  async checkAndRotate(providers: string[]): Promise<void> {
    this.lastCheck = new Date();

    const config = this.storage.getConfig();
    const providersToCheck = providers.length > 0 ? providers : ProviderFactory.list();

    await this.logger.debug('Starting rotation check...');

    // Process providers in parallel for improved performance
    const results = await Promise.allSettled(
      providersToCheck.map(async (providerName) => {
        const providerConfig = config.rotation[providerName] as { strategy: string } | undefined;

        if (!providerConfig || providerConfig.strategy === 'manual') {
          await this.logger.debug(`Skipping ${providerName} (manual strategy)`);
          return;
        }

        try {
          const providerInstance = ProviderFactory.create(providerName, this.storage);
          await providerInstance.loadFromStorage();

          const keys = providerInstance.listKeys();
          if (keys.length === 0) {
            await this.logger.debug(`Skipping ${providerName} (no keys)`);
            return;
          }

          const context = {
            provider: providerInstance,
            config: {
              ...providerConfig,
              strategy: providerConfig.strategy as 'schedule' | 'quota' | 'manual',
            },
            lastRotation: undefined,
          };

          const shouldRotate = await this.rotator.shouldRotate(context);

          if (shouldRotate) {
            await this.logger.info(`[${new Date().toISOString()}] Rotating ${providerName}...`);

            const result = await this.rotator.rotate(context);

            const event: RotationEvent = {
              provider: providerName,
              success: result.success,
              previousKey: result.previousKeyId,
              newKey: result.newKeyId,
              reason: result.reason,
              timestamp: new Date(),
            };

            this.emit('rotation', event);

            if (result.success) {
              this.rotationsPerformed++;
              await this.logger.info(`✓ ${providerName} rotated successfully (previous: ${result.previousKeyId}, new: ${result.newKeyId})`);
            } else {
              this.rotationsFailed++;
              await this.logger.error(`✗ ${providerName} rotation failed: ${result.reason}`);
              this.emit('rotationFailed', event);
            }
          } else {
            await this.logger.debug(`No rotation needed for ${providerName}`);
          }
        } catch (error) {
          this.rotationsFailed++;
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          await this.logger.error(`Error checking ${providerName}: ${errorMessage}`);
          this.emit('error', { provider: providerName, error: errorMessage });
        }
      })
    );

    // Log summary of any rejected promises
    const rejected = results.filter(r => r.status === 'rejected');
    if (rejected.length > 0) {
      await this.logger.warn(`${rejected.length} provider(s) encountered unexpected errors`);
    }

    await this.logger.debug('Rotation check completed');
  }

  /**
   * Perform a health check on all providers (parallel processing)
   */
  async healthCheck(): Promise<Record<string, boolean>> {
    const providers = ProviderFactory.list();

    // Check all providers in parallel
    const results = await Promise.allSettled(
      providers.map(async (providerName): Promise<[string, boolean]> => {
        try {
          const providerInstance = ProviderFactory.create(providerName, this.storage);
          await providerInstance.loadFromStorage();
          const currentKey = providerInstance.getCurrentKey();

          if (!currentKey) {
            return [providerName, false];
          }

          const isValid = await providerInstance.validateKey(currentKey.value);

          if (!isValid) {
            await this.logger.warn(`Health check failed for ${providerName} (invalid key)`);
          }

          return [providerName, isValid];
        } catch (error) {
          await this.logger.error(`Health check error for ${providerName}: ${error}`);
          return [providerName, false];
        }
      })
    );

    // Convert results array to object
    const healthResults: Record<string, boolean> = {};
    for (const result of results) {
      if (result.status === 'fulfilled') {
        const [provider, isHealthy] = result.value;
        healthResults[provider] = isHealthy;
      }
    }

    return healthResults;
  }

  /**
   * Get usage statistics for all providers (parallel processing)
   */
  async getUsageStats(): Promise<Record<string, { used: number; max: number; percentage: number }>> {
    const providers = ProviderFactory.list();

    // Fetch usage stats for all providers in parallel
    const results = await Promise.allSettled(
      providers.map(async (providerName): Promise<[string, { used: number; max: number; percentage: number }] | null> => {
        try {
          const providerInstance = ProviderFactory.create(providerName, this.storage);
          await providerInstance.loadFromStorage();
          const currentKey = providerInstance.getCurrentKey();

          if (!currentKey) {
            return null;
          }

          const usage = await providerInstance.getUsage(currentKey.value);
          return [providerName, {
            used: usage.used,
            max: usage.max,
            percentage: usage.percentageUsed,
          }];
        } catch {
          // Skip errors for individual providers
          return null;
        }
      })
    );

    // Convert results to object, filtering out nulls
    const stats: Record<string, { used: number; max: number; percentage: number }> = {};
    for (const result of results) {
      if (result.status === 'fulfilled' && result.value !== null) {
        const [provider, stat] = result.value;
        stats[provider] = stat;
      }
    }

    return stats;
  }
}
