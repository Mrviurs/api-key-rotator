/**
 * CLI Configuration
 */

import { Command } from 'commander';
import chalk from 'chalk';

export interface CLIOptions {
  verbose?: boolean;
  json?: boolean;
  config?: string;
}

export interface CLIContext {
  storage: any; // SecureStorage
  rotator: any; // RotatorEngine
  options: CLIOptions;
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
export function log(message: string, context: CLIContext): void {
  if (context.options.verbose) {
    console.log(chalk.gray(`[DEBUG] ${message}`));
  }
}

/**
 * Log error
 */
export function logError(message: string, error?: unknown): void {
  console.error(chalk.red(`✗ Error: ${message}`));
  if (error instanceof Error && process.env.DEBUG) {
    console.error(chalk.gray(error.stack));
  }
}

/**
 * Log success
 */
export function logSuccess(message: string): void {
  console.log(chalk.green(`✓ ${message}`));
}

/**
 * Log warning
 */
export function logWarning(message: string): void {
  console.log(chalk.yellow(`⚠ ${message}`));
}

/**
 * Log info
 */
export function logInfo(message: string): void {
  console.log(chalk.blue(`ℹ ${message}`));
}

/**
 * Output JSON if requested
 */
export function output(data: unknown, context: CLIContext): void {
  if (context.options.json) {
    console.log(JSON.stringify(data, null, 2));
  }
}
