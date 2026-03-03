#!/usr/bin/env node

/**
 * CLI Interface for API Key Rotator
 */

import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import * as fs from 'fs/promises';
import { ProviderFactory } from '../providers/index.js';
import { SecureStorage } from '../core/storage.js';
import { RotatorEngine } from '../core/rotator.js';

const program = new Command();
const storage = new SecureStorage();
const rotator = new RotatorEngine();

program
  .name('api-key-rotator')
  .description('API Key rotation tool for Claude Code and other AI services')
  .version('0.1.0');

// Initialize command
program
  .command('init')
  .description('Initialize configuration')
  .action(async () => {
    console.log(chalk.blue('Initializing API Key Rotator...'));
    await storage.init();
    console.log(chalk.green('✓ Configuration initialized'));
    console.log(chalk.gray(`Config location: ~/.api-key-rotator`));
  });

// Add key command
program
  .command('add <provider>')
  .description('Add a new API key')
  .option('-k, --key <key>', 'API key value')
  .option('-p, --priority <number>', 'Key priority (0-100)', '0')
  .action(async (provider: string, options) => {
    await storage.init();

    if (!ProviderFactory.list().includes(provider)) {
      console.error(chalk.red(`Unknown provider: ${provider}`));
      console.log(chalk.gray('Available providers:'), ProviderFactory.list().join(', '));
      process.exit(1);
    }

    const apiKey = options.key || (
      await inquirer.prompt([
        {
          type: 'password',
          name: 'key',
          message: 'Enter API key:',
          mask: '*',
        },
      ])
    ).key;

    const priority = parseInt(options.priority, 10);

    try {
      const providerInstance = ProviderFactory.create(provider, storage);
      await providerInstance.loadFromStorage();
      await providerInstance.addKey(apiKey, priority);
      console.log(chalk.green(`✓ API key added for ${provider}`));
    } catch (error) {
      console.error(chalk.red('Failed to add API key:'), error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

// Remove key command
program
  .command('remove <provider> <keyId>')
  .description('Remove an API key')
  .action(async (provider: string, keyId: string) => {
    await storage.init();

    try {
      const providerInstance = ProviderFactory.create(provider, storage);
      await providerInstance.removeKey(keyId);
      console.log(chalk.green(`✓ API key removed from ${provider}`));
    } catch (error) {
      console.error(chalk.red('Failed to remove API key:'), error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

// List keys command
program
  .command('list <provider>')
  .description('List all API keys for a provider')
  .action(async (provider: string) => {
    await storage.init();

    if (!ProviderFactory.list().includes(provider)) {
      console.error(chalk.red(`Unknown provider: ${provider}`));
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);
    await providerInstance.loadFromStorage();
    const keys = providerInstance.listKeys();
    const currentKey = providerInstance.getCurrentKey();

    console.log(chalk.bold(`\n${provider.toUpperCase()} API Keys:\n`));

    if (keys.length === 0) {
      console.log(chalk.gray('  No keys configured'));
      return;
    }

    keys.forEach((key) => {
      const isCurrent = key.id === currentKey?.id;
      const status = isCurrent ? chalk.green('● ACTIVE') : chalk.gray('○');
      const maskedKey = `${key.value.slice(0, 8)}...${key.value.slice(-4)}`;

      console.log(`  ${status} ${key.id}`);
      console.log(`    Key: ${maskedKey}`);
      console.log(`    Priority: ${key.priority}`);
      if (key.quota) {
        const percentage = ((key.quota.used / key.quota.max) * 100).toFixed(1);
        console.log(`    Quota: ${key.quota.used}/${key.quota.max} (${percentage}%)`);
      }
      console.log(`    Created: ${key.createdAt.toLocaleString()}`);
      console.log();
    });
  });

// Rotate command
program
  .command('rotate <provider>')
  .description('Manually rotate API keys')
  .action(async (provider: string) => {
    await storage.init();

    if (!ProviderFactory.list().includes(provider)) {
      console.error(chalk.red(`Unknown provider: ${provider}`));
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);
    const currentKey = providerInstance.getCurrentKey();

    console.log(chalk.blue(`Rotating ${provider} API key...`));

    const result = await providerInstance.rotate();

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
      process.exit(1);
    }
  });

// Status command
program
  .command('status')
  .description('Show status of all providers')
  .action(async () => {
    await storage.init();
    const config = storage.getConfig();

    console.log(chalk.bold('\nAPI Key Rotator Status\n'));

    const providers = ProviderFactory.list();

    if (providers.length === 0) {
      console.log(chalk.gray('  No providers configured'));
      return;
    }

    for (const providerName of providers) {
      const providerInstance = ProviderFactory.create(providerName, storage);
      await providerInstance.loadFromStorage();
      const keys = providerInstance.listKeys();
      const currentKey = providerInstance.getCurrentKey();

      const hasKeys = keys.length > 0;
      const status = hasKeys ? chalk.green('✓') : chalk.yellow('○');

      console.log(`${status} ${providerName}`);
      if (hasKeys) {
        console.log(`  Keys: ${keys.length}`);
        console.log(`  Active: ${currentKey?.id || 'None'}`);
      } else {
        console.log(chalk.gray('  No keys configured'));
      }
      console.log();
    }
  });

// Export command (for use with Claude Code)
program
  .command('export <provider>')
  .description('Export the current API key as an environment variable')
  .option('-f, --format <format>', 'Export format (env|bash|zsh|fish|json|powershell|cmd)', 'bash')
  .option('-o, --output <file>', 'Output file path')
  .action(async (provider: string, options) => {
    await storage.init();

    const providerInstance = ProviderFactory.create(provider, storage);
    await providerInstance.loadFromStorage();
    const currentKey = providerInstance.getCurrentKey();

    if (!currentKey) {
      console.error(chalk.red('No active key found'));
      process.exit(1);
    }

    const { EnvInjector } = await import('../core/env-injector.js');
    const injector = new EnvInjector();

    const envVarName = `${provider.toUpperCase()}_API_KEY`;
    const format = options.format;

    switch (format) {
      case 'env':
        console.log(`${envVarName}=${currentKey.value}`);
        break;
      case 'bash':
      case 'zsh':
        console.log(`export ${envVarName}="${currentKey.value}"`);
        break;
      case 'fish':
        console.log(`set -gx ${envVarName} "${currentKey.value}"`);
        break;
      case 'json':
        console.log(JSON.stringify({ [envVarName]: currentKey.value }, null, 2));
        break;
      case 'powershell':
        console.log(`$env:${envVarName}="${currentKey.value}"`);
        break;
      case 'cmd':
        console.log(`set ${envVarName}=${currentKey.value}`);
        break;
      default:
        console.log(`export ${envVarName}="${currentKey.value}"`);
    }

    if (options.output) {
      const { promises: fs } = await import('fs');
      await fs.writeFile(options.output, currentKey.value, { mode: 0o600 });
      console.log(chalk.gray(`\nKey written to ${options.output}`));
    }
  });

// Env command - export all or multiple providers
program
  .command('env [providers...]')
  .description('Export environment variables for API keys')
  .option('-f, --format <format>', 'Export format (env|bash|zsh|fish|json|powershell|cmd)', 'env')
  .option('-o, --output <file>', 'Output file path')
  .option('-a, --append', 'Append to existing file instead of overwriting')
  .option('-p, --prefix <prefix>', 'Custom prefix for environment variable names')
  .option('--setup', 'Show shell setup instructions')
  .action(async (providers: string[], options) => {
    await storage.init();

    const { EnvInjector } = await import('../core/env-injector.js');
    const injector = new EnvInjector();

    // Show setup instructions
    if (options.setup) {
      const shellType = options.format as 'bash' | 'zsh' | 'fish' | 'powershell';
      if (['bash', 'zsh', 'fish', 'powershell'].includes(shellType)) {
        console.log(chalk.bold('\nSetup Instructions:\n'));
        console.log(injector.getSetupInstructions(shellType));
        console.log();
      } else {
        console.log(chalk.yellow('Setup instructions available for: bash, zsh, fish, powershell\n'));
      }
      return;
    }

    // Get providers to export
    const providerList = providers.length > 0
      ? providers
      : ProviderFactory.list();

    // Load and collect provider instances
    const providerInstances: any[] = [];
    for (const name of providerList) {
      try {
        const instance = ProviderFactory.create(name, storage);
        await instance.loadFromStorage();
        const currentKey = instance.getCurrentKey();
        if (currentKey) {
          providerInstances.push(instance);
        }
      } catch {
        // Skip invalid providers
      }
    }

    if (providerInstances.length === 0) {
      console.log(chalk.yellow('No API keys configured'));
      return;
    }

    // Export
    try {
      const output = await injector.export(providerInstances, {
        format: options.format,
        output: options.output,
        append: options.append,
        prefix: options.prefix,
      });

      console.log(output);

      if (options.output) {
        console.log(chalk.green(`\n✓ Exported to ${options.output}`));
        console.log(chalk.gray(`  Format: ${options.format}`));
        console.log(chalk.gray(`  Providers: ${providerInstances.length}`));

        if (options.append) {
          console.log(chalk.gray('  Mode: append'));
        }
      }
    } catch (error) {
      console.error(chalk.red('Export failed:'), error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

// Validate command
program
  .command('validate <provider>')
  .description('Validate an API key')
  .option('-k, --key <key>', 'API key to validate (validates current key if not specified)')
  .action(async (provider: string, options) => {
    await storage.init();

    if (!ProviderFactory.list().includes(provider)) {
      console.error(chalk.red(`Unknown provider: ${provider}`));
      console.log(chalk.gray('Available providers:'), ProviderFactory.list().join(', '));
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);

    let keyToValidate = options.key;
    if (!keyToValidate) {
      const currentKey = providerInstance.getCurrentKey();
      if (!currentKey) {
        console.error(chalk.red('No current key found to validate'));
        process.exit(1);
      }
      keyToValidate = currentKey.value;
    }

    console.log(chalk.blue(`Validating ${provider} API key...`));

    const isValid = await providerInstance.validateKey(keyToValidate);

    if (isValid) {
      console.log(chalk.green('✓ API key is valid'));
    } else {
      console.log(chalk.red('✗ API key is invalid'));
      process.exit(1);
    }
  });

// Usage command
program
  .command('usage <provider>')
  .description('Check usage/quota for the current API key')
  .action(async (provider: string) => {
    await storage.init();

    if (!ProviderFactory.list().includes(provider)) {
      console.error(chalk.red(`Unknown provider: ${provider}`));
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);
    const currentKey = providerInstance.getCurrentKey();

    if (!currentKey) {
      console.error(chalk.red('No current key found'));
      process.exit(1);
    }

    console.log(chalk.blue(`Checking ${provider} usage...`));

    const usage = await providerInstance.getUsage(currentKey.value);

    console.log(chalk.bold(`\n${provider.toUpperCase()} Usage:\n`));
    console.log(`  Used: ${usage.used.toLocaleString()}`);
    console.log(`  Limit: ${usage.max.toLocaleString()}`);

    if (usage.max > 0) {
      const percentage = ((usage.used / usage.max) * 100).toFixed(1);
      const barLength = 30;
      const filled = Math.round((usage.used / usage.max) * barLength);
      const empty = barLength - filled;

      const bar = chalk.green('█'.repeat(filled)) + chalk.gray('█'.repeat(empty));
      console.log(`  Progress: [${bar}] ${percentage}%`);
    }

    if (usage.resetAt) {
      const resetTime = usage.resetAt.toLocaleString();
      console.log(`  Reset: ${resetTime}`);
    }
    console.log();
  });

// Config command
program
  .command('config <provider>')
  .description('Configure rotation strategy for a provider')
  .option('-s, --strategy <strategy>', 'Rotation strategy (manual|quota|schedule)', 'manual')
  .option('-t, --threshold <number>', 'Quota threshold (0-1)', '0.9')
  .option('-c, --cron <schedule>', 'Cron schedule for time-based rotation')
  .action(async (provider: string, options) => {
    await storage.init();

    if (!ProviderFactory.list().includes(provider)) {
      console.error(chalk.red(`Unknown provider: ${provider}`));
      process.exit(1);
    }

    const validStrategies = ['manual', 'quota', 'schedule'];
    if (!validStrategies.includes(options.strategy)) {
      console.error(chalk.red(`Invalid strategy: ${options.strategy}`));
      console.log(chalk.gray('Available strategies:'), validStrategies.join(', '));
      process.exit(1);
    }

    const config = storage.getConfig();
    const threshold = parseFloat(options.threshold);

    if (options.strategy === 'quota' && (threshold < 0 || threshold > 1)) {
      console.error(chalk.red('Threshold must be between 0 and 1'));
      process.exit(1);
    }

    config.rotation[provider] = {
      strategy: options.strategy,
      threshold: options.strategy === 'quota' ? threshold : undefined,
      cron: options.strategy === 'schedule' ? options.cron : undefined,
    };

    await storage.saveConfig(config);

    console.log(chalk.green(`✓ Configuration updated for ${provider}`));
    console.log(chalk.gray(`  Strategy: ${options.strategy}`));
    if (options.strategy === 'quota') {
      console.log(chalk.gray(`  Threshold: ${(threshold * 100).toFixed(0)}%`));
    }
    if (options.strategy === 'schedule' && options.cron) {
      console.log(chalk.gray(`  Schedule: ${options.cron}`));
    }
  });

// Daemon command
program
  .command('daemon')
  .description('Run in daemon mode for automatic key rotation')
  .option('-i, --interval <seconds>', 'Check interval in seconds', '60')
  .option('-l, --log-level <level>', 'Log level (debug|info|warn|error)', 'info')
  .option('-p, --providers <providers>', 'Comma-separated list of providers to monitor')
  .option('-d, --daemonize', 'Run as background daemon (Unix-only)')
  .option('-o, --once', 'Run check once and exit')
  .option('-h, --health-check', 'Perform health check and exit')
  .action(async (options) => {
    await storage.init();

    const { Daemon } = await import('../core/daemon.js');
    const daemon = new Daemon(storage, { logLevel: options.logLevel });

    // Handle health check mode
    if (options.healthCheck) {
      console.log(chalk.blue('Performing health check...\n'));

      const healthResults = await daemon.healthCheck();

      console.log(chalk.bold('Health Check Results:\n'));

      let allHealthy = true;
      for (const [provider, isHealthy] of Object.entries(healthResults)) {
        const status = isHealthy ? chalk.green('✓ HEALTHY') : chalk.red('✗ UNHEALTHY');
        console.log(`  ${status} ${provider}`);
        if (!isHealthy) allHealthy = false;
      }

      console.log();

      // Also show usage stats
      const stats = await daemon.getUsageStats();
      if (Object.keys(stats).length > 0) {
        console.log(chalk.bold('Usage Statistics:\n'));

        for (const [provider, stat] of Object.entries(stats)) {
          const percentage = stat.percentage.toFixed(1);
          const barLength = 20;
          const filled = Math.round((stat.used / stat.max) * barLength);
          const empty = barLength - filled;
          const bar = stat.percentage > 90 ? chalk.red('█'.repeat(filled)) :
                       stat.percentage > 70 ? chalk.yellow('█'.repeat(filled)) :
                       chalk.green('█'.repeat(filled)) + chalk.gray('█'.repeat(empty));

          console.log(`  ${provider}:`);
          console.log(`    Usage: ${bar} ${percentage}%`);
          console.log(`    ${stat.used.toLocaleString()} / ${stat.max.toLocaleString()}`);
        }

        console.log();
      }

      process.exit(allHealthy ? 0 : 1);
    }

    // Handle once mode
    if (options.once) {
      console.log(chalk.blue('Running single check...\n'));

      daemon.on('rotation', (event: any) => {
        if (event.success) {
          console.log(chalk.green(`✓ ${event.provider} rotated`));
        } else {
          console.log(chalk.red(`✗ ${event.provider} rotation failed: ${event.reason}`));
        }
      });

      const providers = options.providers ? options.providers.split(',') : [];
      await daemon.checkAndRotate(providers);

      const status = daemon.getStatus();
      console.log(chalk.gray(`\nRotations: ${status.rotationsPerformed}, Failed: ${status.rotationsFailed}`));

      process.exit(0);
    }

    // Handle daemonize (background mode)
    if (options.daemonize) {
      if (process.platform === 'win32') {
        console.log(chalk.yellow('Background daemon mode is not supported on Windows'));
        console.log(chalk.gray('Use: api-key-rotator daemon (runs in foreground)\n'));
        process.exit(1);
      }

      const { spawn } = await import('child_process');

      const logFile = await import('../config/paths.js').then(m => m.getLogFilePath());
      const out = await fs.open(logFile, 'a');

      const child = spawn(process.argv[0], process.argv.slice(1).filter(arg => arg !== '-d' && arg !== '--daemonize'), {
        detached: true,
        stdio: ['ignore', out.fd, out.fd],
      });

      child.unref();

      console.log(chalk.green('✓ Daemon started in background'));
      console.log(chalk.gray(`  PID: ${child.pid}`));
      console.log(chalk.gray(`  Logs: ${logFile}\n`));
      process.exit(0);
    }

    // Regular daemon mode
    const providers = options.providers ? options.providers.split(',') : [];

    console.log(chalk.blue.bold('\n🔄 API Key Rotator Daemon\n'));
    console.log(chalk.gray(`Check interval: ${options.interval}s`));
    console.log(chalk.gray(`Log level: ${options.logLevel}`));
    console.log(chalk.gray(`Providers: ${providers.length > 0 ? providers.join(', ') : 'all'}`));
    console.log(chalk.gray('Press Ctrl+C to stop\n'));

    // Set up event listeners
    daemon.on('rotation', (event: any) => {
      if (event.success) {
        console.log(chalk.green(`[${event.timestamp.toISOString()}] ✓ ${event.provider} rotated`));
      } else {
        console.log(chalk.red(`[${event.timestamp.toISOString()}] ✗ ${event.provider} rotation failed: ${event.reason}`));
      }
    });

    daemon.on('error', (event: any) => {
      console.log(chalk.red(`[${new Date().toISOString()}] ✗ Error in ${event.provider}: ${event.error}`));
    });

    // Handle graceful shutdown
    process.on('SIGINT', async () => {
      console.log(chalk.yellow('\n\nStopping daemon...'));
      await daemon.stop();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      await daemon.stop();
      process.exit(0);
    });

    // Start the daemon
    await daemon.start({
      checkInterval: parseInt(options.interval, 10),
      logLevel: options.logLevel,
      providers,
    });

    // Keep process alive
    await new Promise(() => {});
  });

// Providers command
program
  .command('providers')
  .description('List all available providers')
  .action(() => {
    const providers = ProviderFactory.list();

    console.log(chalk.bold('\nAvailable Providers:\n'));

    providers.forEach((provider) => {
      console.log(`  ${chalk.cyan('•')} ${provider}`);
    });

    console.log(chalk.gray(`\nTotal: ${providers.length} providers\n`));
  });

// Interactive mode
program
  .command('interactive')
  .alias('i')
  .description('Enter interactive mode for key management')
  .action(async () => {
    await storage.init();

    console.log(chalk.blue.bold('\n🔑 API Key Rotator - Interactive Mode\n'));

    while (true) {
      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: 'What would you like to do?',
          choices: [
            { name: '📋 List all keys', value: 'list' },
            { name: '➕ Add a new key', value: 'add' },
            { name: '🔄 Rotate keys', value: 'rotate' },
            { name: '❌ Remove a key', value: 'remove' },
            { name: '✅ Validate a key', value: 'validate' },
            { name: '📊 Check usage', value: 'usage' },
            { name: '⚙️  Configure strategy', value: 'config' },
            { name: '📺 Show status', value: 'status' },
            { name: '🚪 Exit', value: 'exit' },
          ],
        },
      ]);

      if (action === 'exit') {
        console.log(chalk.gray('\nGoodbye!\n'));
        process.exit(0);
      }

      if (action === 'status') {
        const config = storage.getConfig();
        const providers = ProviderFactory.list();

        console.log(chalk.bold('\n📺 Status:\n'));

        for (const providerName of providers) {
          const providerInstance = ProviderFactory.create(providerName, storage);
          const keys = providerInstance.listKeys();
          const currentKey = providerInstance.getCurrentKey();

          const hasKeys = keys.length > 0;
          const status = hasKeys ? chalk.green('✓') : chalk.yellow('○');

          console.log(`${status} ${providerName}`);
          if (hasKeys) {
            console.log(`   Keys: ${keys.length}`);
            console.log(`   Active: ${currentKey?.id || 'None'}`);
            const rotationConfig = config.rotation[providerName] as { strategy: string } | undefined;
            console.log(`   Strategy: ${rotationConfig?.strategy || 'manual'}`);
          } else {
            console.log(chalk.gray('   No keys configured'));
          }
          console.log();
        }
        continue;
      }

      if (action === 'list') {
        const { provider } = await inquirer.prompt([
          {
            type: 'list',
            name: 'provider',
            message: 'Select provider:',
            choices: ProviderFactory.list(),
          },
        ]);

        const providerInstance = ProviderFactory.create(provider, storage);
        const keys = providerInstance.listKeys();
        const currentKey = providerInstance.getCurrentKey();

        console.log(chalk.bold(`\n${provider.toUpperCase()} Keys:\n`));

        if (keys.length === 0) {
          console.log(chalk.gray('  No keys configured\n'));
          continue;
        }

        keys.forEach((key) => {
          const isCurrent = key.id === currentKey?.id;
          const status = isCurrent ? chalk.green('● ACTIVE') : chalk.gray('○');
          const maskedKey = `${key.value.slice(0, 8)}...${key.value.slice(-4)}`;

          console.log(`  ${status} ${key.id}`);
          console.log(`     Key: ${maskedKey}`);
          console.log(`     Priority: ${key.priority}`);
          if (key.quota) {
            const percentage = ((key.quota.used / key.quota.max) * 100).toFixed(1);
            console.log(`     Quota: ${key.quota.used}/${key.quota.max} (${percentage}%)`);
          }
          console.log();
        });
        continue;
      }

      if (action === 'add') {
        const { provider } = await inquirer.prompt([
          {
            type: 'list',
            name: 'provider',
            message: 'Select provider:',
            choices: ProviderFactory.list(),
          },
        ]);

        const { key, priority } = await inquirer.prompt([
          {
            type: 'password',
            name: 'key',
            message: 'Enter API key:',
            mask: '*',
          },
          {
            type: 'number',
            name: 'priority',
            message: 'Enter priority (0-100):',
            default: 0,
          },
        ]);

        try {
          const providerInstance = ProviderFactory.create(provider, storage);
          await providerInstance.addKey(key, priority);
          console.log(chalk.green(`\n✓ Key added for ${provider}\n`));
        } catch (error) {
          console.error(chalk.red('\n✗ Failed to add key:'), error instanceof Error ? error.message : error, '\n');
        }
        continue;
      }

      if (action === 'rotate') {
        const { provider } = await inquirer.prompt([
          {
            type: 'list',
            name: 'provider',
            message: 'Select provider to rotate:',
            choices: ProviderFactory.list(),
          },
        ]);

        const providerInstance = ProviderFactory.create(provider, storage);
        const result = await providerInstance.rotate();

        if (result.success) {
          console.log(chalk.green(`\n✓ ${provider} rotated successfully`));
          if (result.previousKeyId) {
            console.log(chalk.gray(`  Previous: ${result.previousKeyId}`));
          }
          if (result.newKeyId) {
            console.log(chalk.gray(`  New: ${result.newKeyId}`));
          }
          console.log();
        } else {
          console.error(chalk.red(`\n✗ Rotation failed: ${result.reason}\n`));
        }
        continue;
      }

      if (action === 'remove') {
        const { provider } = await inquirer.prompt([
          {
            type: 'list',
            name: 'provider',
            message: 'Select provider:',
            choices: ProviderFactory.list(),
          },
        ]);

        const providerInstance = ProviderFactory.create(provider, storage);
        const keys = providerInstance.listKeys();

        if (keys.length === 0) {
          console.log(chalk.yellow('\nNo keys to remove\n'));
          continue;
        }

        const { keyId } = await inquirer.prompt([
          {
            type: 'list',
            name: 'keyId',
            message: 'Select key to remove:',
            choices: keys.map((k) => ({
              name: `${k.id.slice(0, 16)}... (Priority: ${k.priority})`,
              value: k.id,
            })),
          },
        ]);

        const { confirm } = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'confirm',
            message: 'Are you sure?',
            default: false,
          },
        ]);

        if (confirm) {
          await providerInstance.removeKey(keyId);
          console.log(chalk.green('\n✓ Key removed\n'));
        } else {
          console.log(chalk.gray('\nCancelled\n'));
        }
        continue;
      }

      if (action === 'validate') {
        const { provider } = await inquirer.prompt([
          {
            type: 'list',
            name: 'provider',
            message: 'Select provider:',
            choices: ProviderFactory.list(),
          },
        ]);

        const providerInstance = ProviderFactory.create(provider, storage);
        const currentKey = providerInstance.getCurrentKey();

        if (!currentKey) {
          console.log(chalk.yellow('\nNo current key to validate\n'));
          continue;
        }

        console.log(chalk.blue(`\nValidating ${provider} key...`));
        const isValid = await providerInstance.validateKey(currentKey.value);

        if (isValid) {
          console.log(chalk.green('✓ Key is valid\n'));
        } else {
          console.log(chalk.red('✗ Key is invalid\n'));
        }
        continue;
      }

      if (action === 'usage') {
        const { provider } = await inquirer.prompt([
          {
            type: 'list',
            name: 'provider',
            message: 'Select provider:',
            choices: ProviderFactory.list(),
          },
        ]);

        const providerInstance = ProviderFactory.create(provider, storage);
        const currentKey = providerInstance.getCurrentKey();

        if (!currentKey) {
          console.log(chalk.yellow('\nNo current key\n'));
          continue;
        }

        const usage = await providerInstance.getUsage(currentKey.value);

        console.log(chalk.bold(`\n${provider.toUpperCase()} Usage:\n`));
        console.log(`  Used: ${usage.used.toLocaleString()}`);
        console.log(`  Limit: ${usage.max.toLocaleString()}`);

        if (usage.max > 0) {
          const percentage = ((usage.used / usage.max) * 100).toFixed(1);
          const barLength = 30;
          const filled = Math.round((usage.used / usage.max) * barLength);
          const empty = barLength - filled;
          const bar = chalk.green('█'.repeat(filled)) + chalk.gray('█'.repeat(empty));
          console.log(`  Progress: [${bar}] ${percentage}%`);
        }

        if (usage.resetAt) {
          console.log(`  Reset: ${usage.resetAt.toLocaleString()}`);
        }
        console.log();
        continue;
      }

      if (action === 'config') {
        const { provider } = await inquirer.prompt([
          {
            type: 'list',
            name: 'provider',
            message: 'Select provider:',
            choices: ProviderFactory.list(),
          },
        ]);

        const { strategy } = await inquirer.prompt([
          {
            type: 'list',
            name: 'strategy',
            message: 'Select rotation strategy:',
            choices: [
              { name: '📋 Manual (rotate on command)', value: 'manual' },
              { name: '📊 Quota-based (rotate when limit reached)', value: 'quota' },
              { name: '⏰ Schedule-based (rotate on schedule)', value: 'schedule' },
            ],
          },
        ]);

        const config = storage.getConfig();
        const rotationConfig: { strategy: string; threshold?: number; cron?: string } = {
          strategy,
        };

        if (strategy === 'quota') {
          const { threshold } = await inquirer.prompt([
            {
              type: 'number',
              name: 'threshold',
              message: 'Threshold (0-1, e.g., 0.9 for 90%):',
              default: 0.9,
            },
          ]);
          rotationConfig.threshold = threshold;
        }

        if (strategy === 'schedule') {
          const { cron } = await inquirer.prompt([
            {
              type: 'input',
              name: 'cron',
              message: 'Cron expression (e.g., "0 0 * * *" for daily):',
              default: '0 0 * * *',
            },
          ]);
          rotationConfig.cron = cron;
        }

        config.rotation[provider] = rotationConfig;
        await storage.saveConfig(config);

        console.log(chalk.green(`\n✓ Configuration updated for ${provider}\n`));
      }
    }
  });

// Proxy configuration command
program
  .command('proxy')
  .description('Configure proxy settings')
  .option('-s, --set <url>', 'Set proxy URL (e.g., http://proxy.example.com:8080)')
  .option('-c, --clear', 'Clear proxy configuration')
  .option('-t, --test', 'Test proxy connection')
  .action(async (options) => {
    await storage.init();
    const config = storage.getConfig();

    if (options.clear) {
      config.global.proxy = undefined;
      await storage.saveConfig(config);
      console.log(chalk.green('✓ Proxy configuration cleared'));
      return;
    }

    if (options.set) {
      config.global.proxy = options.set;
      await storage.saveConfig(config);
      console.log(chalk.green('✓ Proxy configured:'), chalk.gray(options.set));
      return;
    }

    if (options.test) {
      const proxyUrl = config.global.proxy;
      if (!proxyUrl) {
        console.log(chalk.yellow('No proxy configured'));
        return;
      }

      console.log(chalk.blue(`Testing proxy: ${proxyUrl}...`));

      const { testProxyConnection, parseProxyConfig } = await import('../core/proxy.js');
      const proxyConfig = parseProxyConfig(proxyUrl);

      if (!proxyConfig) {
        console.log(chalk.red('✗ Invalid proxy configuration'));
        return;
      }

      const isConnected = await testProxyConnection(proxyConfig);

      if (isConnected) {
        console.log(chalk.green('✓ Proxy connection successful'));
      } else {
        console.log(chalk.red('✗ Proxy connection failed'));
      }
      return;
    }

    // Show current proxy configuration
    if (config.global.proxy) {
      console.log(chalk.bold('\nProxy Configuration:\n'));
      console.log(`  URL: ${chalk.cyan(config.global.proxy)}`);
      console.log();
    } else {
      console.log(chalk.gray('\nNo proxy configured\n'));
    }
  });

program.parse();
