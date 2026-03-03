/**
 * CLI Command Helpers
 * Shared utilities for CLI commands
 */

import chalk from 'chalk';
import { Provider } from '../core/provider.js';
import { ApiKey } from '../core/provider.js';

/**
 * Display formatted key information
 */
export function displayKeyInfo(key: ApiKey, isActive: boolean): void {
  const status = isActive ? chalk.green('● ACTIVE') : chalk.gray('○');
  const maskedKey = `${key.value.slice(0, 8)}...${key.value.slice(-4)}`;

  console.log(`  ${status} ${key.id}`);
  console.log(`    Key: ${chalk.gray(maskedKey)}`);
  console.log(`    Priority: ${key.priority}`);

  if (key.quota) {
    const percentage = ((key.quota.used / key.quota.max) * 100).toFixed(1);
    const barLength = 20;
    const filled = Math.round((key.quota.used / key.quota.max) * barLength);
    const empty = barLength - filled;

    let barColor = chalk.green;
    if (key.quota.used / key.quota.max > 0.8) barColor = chalk.yellow;
    if (key.quota.used / key.quota.max > 0.95) barColor = chalk.red;

    const bar = barColor('█'.repeat(filled)) + chalk.gray('█'.repeat(empty));
    console.log(`    Quota: ${key.quota.used}/${key.quota.max} [${bar}] ${percentage}%`);
  }

  console.log(`    Created: ${chalk.gray(key.createdAt.toLocaleString())}`);
  if (key.lastUsedAt) {
    console.log(`    Last Used: ${chalk.gray(key.lastUsedAt.toLocaleString())}`);
  }
  console.log();
}

/**
 * Display provider status
 */
export function displayProviderStatus(
  providerName: string,
  provider: Provider,
  detailed = false
): void {
  const keys = provider.listKeys();
  const currentKey = provider.getCurrentKey();
  const hasKeys = keys.length > 0;
  const status = hasKeys ? chalk.green('✓') : chalk.yellow('○');

  console.log(`${status} ${chalk.cyan(providerName)}`);

  if (hasKeys) {
    console.log(`  Keys: ${chalk.bold(keys.length.toString())}`);
    console.log(`  Active: ${currentKey?.id || chalk.gray('None')}`);

    if (detailed && currentKey) {
      const maskedKey = `${currentKey.value.slice(0, 8)}...${currentKey.value.slice(-4)}`;
      console.log(`  Current Key: ${chalk.gray(maskedKey)}`);
    }
  } else {
    console.log(chalk.gray('  No keys configured'));
  }
  console.log();
}

/**
 * Display usage information
 */
export function displayUsage(providerName: string, usage: { used: number; max: number; resetAt?: Date }): void {
  console.log(chalk.bold(`\n${providerName.toUpperCase()} Usage:\n`));
  console.log(`  Used: ${chalk.cyan(usage.used.toLocaleString())}`);
  console.log(`  Limit: ${chalk.cyan(usage.max.toLocaleString())}`);

  if (usage.max > 0) {
    const percentage = ((usage.used / usage.max) * 100).toFixed(1);
    const barLength = 30;
    const filled = Math.min(Math.round((usage.used / usage.max) * barLength), barLength);
    const empty = barLength - filled;

    let barColor = chalk.green;
    if (usage.used / usage.max > 0.8) barColor = chalk.yellow;
    if (usage.used / usage.max > 0.95) barColor = chalk.red;

    const bar = barColor('█'.repeat(filled)) + chalk.gray('█'.repeat(empty));
    console.log(`  Progress: [${bar}] ${percentage}%`);
  }

  if (usage.resetAt) {
    const now = new Date();
    const diff = usage.resetAt.getTime() - now.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    console.log(`  Reset: ${chalk.gray(usage.resetAt.toLocaleString())}`);
    console.log(`  Time until reset: ${chalk.gray(`${hours}h ${minutes}m`)}`);
  }
  console.log();
}

/**
 * Display rotation result
 */
export function displayRotationResult(result: { success: boolean; previousKeyId?: string; newKeyId?: string; reason: string }): void {
  if (result.success) {
    console.log(chalk.green('✓ Rotation successful'));
    if (result.previousKeyId) {
      console.log(chalk.gray(`  Previous: ${result.previousKeyId}`));
    }
    if (result.newKeyId) {
      console.log(chalk.gray(`  New: ${result.newKeyId}`));
    }
  } else {
    console.error(chalk.red('✗ Rotation failed:'), result.reason);
  }
}

/**
 * Format bytes to human readable
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

/**
 * Spinner for long operations
 */
export class Spinner {
  private frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
  private frameIndex = 0;
  private interval?: NodeJS.Timeout;
  private message = '';

  start(message: string): void {
    this.message = message;
    this.interval = setInterval(() => {
      process.stdout.write(`\r${this.frames[this.frameIndex]} ${this.message}`);
      this.frameIndex = (this.frameIndex + 1) % this.frames.length;
    }, 80);
  }

  stop(finalMessage?: string): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = undefined;
    }
    process.stdout.write('\r' + ' '.repeat(this.message.length + 2) + '\r');
    if (finalMessage) {
      console.log(finalMessage);
    }
  }

  succeed(message?: string): void {
    this.stop(message ? chalk.green(`✓ ${message}`) : undefined);
  }

  fail(message?: string): void {
    this.stop(message ? chalk.red(`✗ ${message}`) : undefined);
  }
}

/**
 * Table display helper
 */
export function displayTable(headers: string[], rows: string[][]): void {
  const columnWidths = headers.map((header, i) => {
    const maxRowWidth = Math.max(...rows.map((row) => (row[i] || '').length));
    return Math.max(header.length, maxRowWidth);
  });

  // Header row
  const headerRow = headers.map((header, i) =>
    header.padEnd(columnWidths[i])
  ).join(' | ');
  console.log(chalk.bold(headerRow));

  // Separator
  const separator = columnWidths.map((width) => '-'.repeat(width)).join('-+-');
  console.log(chalk.gray(separator));

  // Data rows
  rows.forEach((row) => {
    const formattedRow = headers.map((_, i) =>
      (row[i] || '').padEnd(columnWidths[i])
    ).join(' | ');
    console.log(formattedRow);
  });
}
