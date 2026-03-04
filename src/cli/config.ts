/**
 * CLI Configuration
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { promises as fs } from 'fs';
import { resolve, dirname } from 'path';
import { SecureStorage } from '../core/storage.js';
import { RotatorEngine } from '../core/rotator.js';

export interface CLIOptions {
  verbose?: boolean;
  json?: boolean;
  config?: string;
}

export interface CLIContext {
  storage: SecureStorage;
  rotator: RotatorEngine;
  options: CLIOptions;
}

// Store global CLI options for access throughout the CLI
let globalOptions: CLIOptions = {};
let customConfigPath: string | null = null;

/**
 * Get the current global CLI options
 */
export function getGlobalOptions(): CLIOptions {
  return globalOptions;
}

/**
 * Set the global CLI options
 */
export function setGlobalOptions(options: CLIOptions): void {
  globalOptions = options;
  if (options.config) {
    customConfigPath = resolve(options.config);
  }
}

/**
 * Get the custom config path if set
 */
export function getCustomConfigPath(): string | null {
  return customConfigPath;
}

/**
 * Create a CLI context with storage and options
 */
export async function createContext(options: CLIOptions = {}): Promise<CLIContext> {
  const storage = new SecureStorage();
  const rotator = new RotatorEngine();

  // Initialize storage with custom config path if provided
  if (options.config) {
    await initCustomConfigPath(options.config);
  }

  await storage.init();

  return { storage, rotator, options };
}

/**
 * Initialize custom config path
 */
async function initCustomConfigPath(configPath: string): Promise<void> {
  const resolvedPath = resolve(configPath);
  const configDir = dirname(resolvedPath);

  // Ensure directory exists
  try {
    await fs.mkdir(configDir, { recursive: true });
  } catch (error) {
    throw new Error(`Failed to create config directory: ${configDir}`);
  }

  // Set environment variable for paths module to pick up
  process.env.API_KEY_ROTATOR_CONFIG_PATH = resolvedPath;
}

/**
 * Create a styled command
 */
export function createCommand(name: string, description: string): Command {
  return new Command(name).description(description);
}

/**
 * Log message based on verbosity
 */
export function log(message: string, context?: CLIContext): void {
  const options = context?.options ?? globalOptions;
  if (options.verbose) {
    console.log(chalk.gray(`[DEBUG] ${message}`));
  }
}

/**
 * Log verbose message (convenience function)
 */
export function logVerbose(message: string): void {
  if (globalOptions.verbose) {
    console.log(chalk.gray(`[DEBUG] ${message}`));
  }
}

/**
 * Log error
 */
export function logError(message: string, error?: unknown): void {
  console.error(chalk.red(`✗ Error: ${message}`));
  if (error instanceof Error && (globalOptions.verbose || process.env.DEBUG)) {
    console.error(chalk.gray(error.stack));
  }
}

/**
 * Log success
 */
export function logSuccess(message: string, context?: CLIContext): void {
  if (context?.options.json) {
    console.log(JSON.stringify({ success: true, message }, null, 2));
  } else {
    console.log(chalk.green(`✓ ${message}`));
  }
}

/**
 * Log warning
 */
export function logWarning(message: string, context?: CLIContext): void {
  if (context?.options.json) {
    console.log(JSON.stringify({ warning: message }, null, 2));
  } else {
    console.log(chalk.yellow(`⚠ ${message}`));
  }
}

/**
 * Log info
 */
export function logInfo(message: string, context?: CLIContext): void {
  if (context?.options.json) {
    console.log(JSON.stringify({ info: message }, null, 2));
  } else {
    console.log(chalk.blue(`ℹ ${message}`));
  }
}

/**
 * Output JSON if requested
 */
export function output(data: unknown, context?: CLIContext): void {
  const options = context?.options ?? globalOptions;
  if (options.json) {
    console.log(JSON.stringify(data, null, 2));
  }
}

/**
 * Check if JSON output mode is enabled
 */
export function isJsonMode(context?: CLIContext): boolean {
  const options = context?.options ?? globalOptions;
  return !!options.json;
}

/**
 * Wrap a command result for JSON output
 */
export function wrapResult(result: {
  success: boolean;
  data?: unknown;
  error?: string;
  message?: string;
}, context?: CLIContext): void {
  if (isJsonMode(context)) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    if (result.success) {
      if (result.message) {
        logSuccess(result.message, context);
      }
      if (result.data) {
        console.log(JSON.stringify(result.data, null, 2));
      }
    } else {
      logError(result.error || 'Command failed');
    }
  }
}
