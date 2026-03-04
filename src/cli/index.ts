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
import * as CLIConfig from './config.js';

const program = new Command();
const storage = new SecureStorage();
const rotator = new RotatorEngine();

// Global options
program
  .name('api-key-rotator')
  .description('API Key rotation tool for Claude Code and other AI services')
  .version('0.1.0')
  .option('-v, --verbose', 'Enable debug output')
  .option('-j, --json', 'Output in JSON format')
  .option('-c, --config <path>', 'Use custom config file path');

// Hook to capture global options before command execution
program.hook('preAction', (thisCommand, actionCommand) => {
  const options = program.opts();
  CLIConfig.setGlobalOptions({
    verbose: options.verbose,
    json: options.json,
    config: options.config,
  });

  CLIConfig.logVerbose(`Executing command: ${actionCommand.name()}`);
  if (options.config) {
    CLIConfig.logVerbose(`Using custom config: ${options.config}`);
  }
});

// Initialize command
program
  .command('init')
  .description('Initialize configuration')
  .action(async () => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());

    CLIConfig.logVerbose('Initializing API Key Rotator...');

    if (CLIConfig.isJsonMode(context)) {
      CLIConfig.output({
        success: true,
        message: 'Configuration initialized',
        configPath: CLIConfig.getCustomConfigPath() || '~/.api-key-rotator',
      }, context);
    } else {
      console.log(chalk.blue('Initializing API Key Rotator...'));
      CLIConfig.logSuccess('Configuration initialized', context);
      console.log(chalk.gray(`Config location: ${CLIConfig.getCustomConfigPath() || '~/.api-key-rotator'}`));
    }
  });

// Add key command
program
  .command('add <provider>')
  .description('Add a new API key for a provider')
  .option('-k, --key <key>', 'API key value (prompts if not provided)')
  .option('-p, --priority <number>', 'Key priority (0-100, lower is higher priority)', '0')
  .addHelpText('after', `
Examples:
  $ api-key-rotator add zhipu
  $ api-key-rotator add openai -k "sk-..." -p 1
  $ api-key-rotator add anthropic --key "sk-ant-..." --priority 0

Available providers:
  ${ProviderFactory.list().join(', ')}`)
  .action(async (provider: string, options) => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose(`Adding API key for provider: ${provider}`);

    if (!ProviderFactory.list().includes(provider)) {
      const errorData = {
        success: false,
        error: `Unknown provider: "${provider}"`,
        availableProviders: ProviderFactory.list(),
      };

      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify(errorData, null, 2));
      } else {
        console.error(chalk.red(`✗ Unknown provider: "${provider}"`));
        console.error('');

        // Try to find similar provider names
        const providers = ProviderFactory.list();
        const similar = providers.filter(p => p.toLowerCase().includes(provider.toLowerCase()) ||
                                              provider.toLowerCase().includes(p.toLowerCase()));

        if (similar.length > 0) {
          console.error(chalk.yellow('Did you mean one of these?'));
          similar.forEach(p => {
            const info = ProviderFactory.create(p, storage).getInfo();
            console.error(`  - ${chalk.cyan(p)} (${info.displayName})`);
          });
          console.error('');
        }

        console.error(chalk.gray('Available providers:'));
        providers.forEach(p => {
          const info = ProviderFactory.create(p, storage).getInfo();
          console.error(`  ${chalk.cyan(p)} - ${info.displayName}`);
        });

        console.error('');
        console.error(chalk.gray('Run:') + ' api-key-rotator providers');
      }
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
    CLIConfig.logVerbose(`Key priority: ${priority}`);

    try {
      const providerInstance = ProviderFactory.create(provider, storage);
      await providerInstance.loadFromStorage();
      await providerInstance.addKey(apiKey, priority);

      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({
          success: true,
          provider,
          priority,
          message: `API key added for ${provider}`,
        }, context);
      } else {
        console.log(chalk.green(`✓ API key added for ${provider}`));
      }
    } catch (error) {
      CLIConfig.logError('Failed to add API key', error);
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({
          success: false,
          error: error instanceof Error ? error.message : String(error),
        }, null, 2));
      }
      process.exit(1);
    }
  });

// Remove key command
program
  .command('remove <provider> <keyId>')
  .description('Remove an API key')
  .action(async (provider: string, keyId: string) => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose(`Removing key ${keyId} from provider ${provider}`);

    try {
      const providerInstance = ProviderFactory.create(provider, storage);
      await providerInstance.loadFromStorage();
      await providerInstance.removeKey(keyId);

      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({
          success: true,
          provider,
          keyId,
          message: `API key removed from ${provider}`,
        }, context);
      } else {
        console.log(chalk.green(`✓ API key removed from ${provider}`));
      }
    } catch (error) {
      CLIConfig.logError('Failed to remove API key', error);
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({
          success: false,
          error: error instanceof Error ? error.message : String(error),
        }, null, 2));
      }
      process.exit(1);
    }
  });

// Edit key command
program
  .command('edit <provider> [keyId]')
  .description('Edit an API key property (e.g., priority)')
  .option('-p, --priority <number>', 'New priority for the key (0-100, lower is higher priority)')
  .addHelpText('after', `

Examples:
  $ api-key-rotator edit zhipu zhipu-abc123... --priority 1
  $ api-key-rotator edit anthropic --priority 0  # Interactive key selection`)
  .action(async (provider: string, keyId: string | undefined, options) => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose(`Editing key for provider: ${provider}`);

    if (!ProviderFactory.list().includes(provider)) {
      CLIConfig.logError(`Unknown provider: ${provider}`);
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({
          success: false,
          error: `Unknown provider: "${provider}"`,
          availableProviders: ProviderFactory.list(),
        }, null, 2));
      }
      process.exit(1);
    }

    // No options provided
    if (options.priority === undefined) {
      const errorMsg = 'No changes specified. Use --priority to set a new priority.';
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({
          success: false,
          error: errorMsg,
        }, null, 2));
      } else {
        console.error(chalk.red('✗ ' + errorMsg));
      }
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);
    await providerInstance.loadFromStorage();
    const keys = providerInstance.listKeys();

    // Interactive key selection if keyId not provided
    let targetKeyId = keyId;
    if (!targetKeyId) {
      if (keys.length === 0) {
        CLIConfig.logError('No keys configured for this provider');
        process.exit(1);
      }

      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({
          success: false,
          error: 'keyId is required in JSON mode',
          availableKeys: keys.map(k => ({ id: k.id, priority: k.priority })),
        }, null, 2));
        process.exit(1);
      }

      const { selectedKey } = await inquirer.prompt([
        {
          type: 'list',
          name: 'selectedKey',
          message: 'Select a key to edit:',
          choices: keys.map((k) => ({
            name: `${k.id.slice(0, 16)}... (Priority: ${k.priority})${k.id === providerInstance.getCurrentKey()?.id ? ' [ACTIVE]' : ''}`,
            value: k.id,
          })),
        },
      ]);
      targetKeyId = selectedKey as string;
    }

    // Validate key exists and targetKeyId is defined
    if (!targetKeyId) {
      CLIConfig.logError('No key selected');
      process.exit(1);
    }

    const keyExists = keys.some(k => k.id === targetKeyId);
    if (!keyExists) {
      CLIConfig.logError(`Key not found: ${targetKeyId}`);
      process.exit(1);
    }

    // Update priority
    if (options.priority !== undefined) {
      const newPriority = parseInt(options.priority, 10);
      if (isNaN(newPriority) || newPriority < 0 || newPriority > 100) {
        CLIConfig.logError('Priority must be a number between 0 and 100');
        process.exit(1);
      }

      CLIConfig.logVerbose(`Updating key ${targetKeyId} priority to ${newPriority}`);

      try {
        await providerInstance.updateKeyPriority(targetKeyId, newPriority);

        if (CLIConfig.isJsonMode(context)) {
          CLIConfig.output({
            success: true,
            provider,
            keyId: targetKeyId,
            priority: newPriority,
            message: `Key priority updated to ${newPriority}`,
          }, context);
        } else {
          console.log(chalk.green(`✓ Key priority updated to ${newPriority}`));
          console.log(chalk.gray(`  Provider: ${provider}`));
          console.log(chalk.gray(`  Key: ${targetKeyId.slice(0, 16)}...`));
        }
      } catch (error) {
        CLIConfig.logError('Failed to update key priority', error);
        if (CLIConfig.isJsonMode(context)) {
          console.log(JSON.stringify({
            success: false,
            error: error instanceof Error ? error.message : String(error),
          }, null, 2));
        }
        process.exit(1);
      }
    }
  });

// List keys command
program
  .command('list <provider>')
  .description('List all API keys for a provider')
  .action(async (provider: string) => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose(`Listing keys for provider: ${provider}`);

    if (!ProviderFactory.list().includes(provider)) {
      CLIConfig.logError(`Unknown provider: ${provider}`);
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);
    await providerInstance.loadFromStorage();
    const keys = providerInstance.listKeys();
    const currentKey = providerInstance.getCurrentKey();

    // JSON output mode
    if (CLIConfig.isJsonMode(context)) {
      const keyData = keys.map((key) => ({
        id: key.id,
        priority: key.priority,
        isActive: key.id === currentKey?.id,
        quota: key.quota ? {
          used: key.quota.used,
          max: key.quota.max,
          percentage: ((key.quota.used / key.quota.max) * 100).toFixed(1) + '%',
        } : undefined,
        createdAt: key.createdAt.toISOString(),
        lastUsedAt: key.lastUsedAt?.toISOString(),
      }));

      CLIConfig.output({
        provider,
        keys: keyData,
        totalKeys: keys.length,
        activeKeyId: currentKey?.id || null,
      }, context);
      return;
    }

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
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose(`Rotating API key for provider: ${provider}`);

    if (!ProviderFactory.list().includes(provider)) {
      CLIConfig.logError(`Unknown provider: ${provider}`);
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);
    await providerInstance.loadFromStorage();
    const currentKey = providerInstance.getCurrentKey();

    CLIConfig.logVerbose(`Current key: ${currentKey?.id || 'none'}`);

    if (!CLIConfig.isJsonMode(context)) {
      console.log(chalk.blue(`Rotating ${provider} API key...`));
    }

    const result = await providerInstance.rotate();

    if (CLIConfig.isJsonMode(context)) {
      CLIConfig.output({
        success: result.success,
        provider,
        previousKeyId: result.previousKeyId,
        newKeyId: result.newKeyId,
        reason: result.reason,
      }, context);
    } else if (result.success) {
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

    // Auto-sync to settings.json after successful rotation
    if (result.success) {
      try {
        const fs = await import('fs/promises');
        const settingsPath = 'C:\\Users\\安山\\.claude\\settings.json';

        // Check if settings.json exists
        try {
          await fs.access(settingsPath);
        } catch {
          // Settings file doesn't exist, skip sync
          return;
        }

        const envVarMap: Record<string, string> = {
          'anthropic': 'ANTHROPIC_AUTH_TOKEN',
          'openai': 'OPENAI_API_KEY',
          'google': 'GOOGLE_API_KEY',
          'zhipu': 'ANTHROPIC_AUTH_TOKEN',
          'moonshot': 'ANTHROPIC_AUTH_TOKEN',
          'minimax': 'ANTHROPIC_AUTH_TOKEN',
        };

        const envVar = envVarMap[provider];
        if (!envVar) {
          return;
        }

        const newKey = providerInstance.getCurrentKey();
        if (!newKey) {
          return;
        }

        // Read and update settings
        const settingsContent = await fs.readFile(settingsPath, 'utf8');
        const settings = JSON.parse(settingsContent);

        if (!settings.env) {
          settings.env = {};
        }

        settings.env[envVar] = newKey.value;

        // Write back
        await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2), 'utf8');

        if (!CLIConfig.isJsonMode(context)) {
          console.log(chalk.gray(`  Synced to settings.json (${envVar})`));
        }
      } catch (error) {
        // Log but don't fail the rotation
        if (!CLIConfig.isJsonMode(context)) {
          console.log(chalk.yellow(`  ⚠ Could not sync to settings.json: ${error instanceof Error ? error.message : String(error)}`));
        }
      }
    }
  });

// Status command
program
  .command('status')
  .description('Show status of all providers')
  .action(async () => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose('Fetching status for all providers');
    const config = storage.getConfig();

    const providers = ProviderFactory.list();

    if (providers.length === 0) {
      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({ providers: [], message: 'No providers configured' }, context);
      } else {
        console.log(chalk.gray('  No providers configured'));
      }
      return;
    }

    // JSON output mode
    if (CLIConfig.isJsonMode(context)) {
      const providerStatus: Record<string, unknown> = {};
      for (const providerName of providers) {
        const providerInstance = ProviderFactory.create(providerName, storage);
        await providerInstance.loadFromStorage();
        const keys = providerInstance.listKeys();
        const currentKey = providerInstance.getCurrentKey();
        const rotationConfig = config.rotation[providerName] as { strategy: string } | undefined;

        providerStatus[providerName] = {
          hasKeys: keys.length > 0,
          keysCount: keys.length,
          activeKeyId: currentKey?.id || null,
          strategy: rotationConfig?.strategy || 'manual',
        };
      }
      CLIConfig.output(providerStatus, context);
      return;
    }

    console.log(chalk.bold('\nAPI Key Rotator Status\n'));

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
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose(`Validating key for provider: ${provider}`);

    if (!ProviderFactory.list().includes(provider)) {
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({
          success: false,
          error: `Unknown provider: "${provider}"`,
          availableProviders: ProviderFactory.list(),
        }, null, 2));
      } else {
        console.error(chalk.red(`✗ Unknown provider: "${provider}"`));
        console.error('');

        // Try to find similar provider names
        const providers = ProviderFactory.list();
        const similar = providers.filter(p => p.toLowerCase().includes(provider.toLowerCase()) ||
                                              provider.toLowerCase().includes(p.toLowerCase()));

        if (similar.length > 0) {
          console.error(chalk.yellow('Did you mean one of these?'));
          similar.forEach(p => {
            const info = ProviderFactory.create(p, storage).getInfo();
            console.error(`  - ${chalk.cyan(p)} (${info.displayName})`);
          });
          console.error('');
        }

        console.error(chalk.gray('Available providers:'));
        providers.forEach(p => {
          const info = ProviderFactory.create(p, storage).getInfo();
          console.error(`  ${chalk.cyan(p)} - ${info.displayName}`);
        });

        console.error('');
        console.error(chalk.gray('Run:') + ' api-key-rotator providers');
      }
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);
    await providerInstance.loadFromStorage();

    let keyToValidate = options.key;
    if (!keyToValidate) {
      const currentKey = providerInstance.getCurrentKey();
      if (!currentKey) {
        CLIConfig.logError('No current key found to validate');
        process.exit(1);
      }
      keyToValidate = currentKey.value;
      CLIConfig.logVerbose(`Validating current key: ${currentKey.id}`);
    }

    if (!CLIConfig.isJsonMode(context)) {
      console.log(chalk.blue(`Validating ${provider} API key...`));
    }

    const isValid = await providerInstance.validateKey(keyToValidate);

    if (CLIConfig.isJsonMode(context)) {
      CLIConfig.output({
        success: isValid,
        provider,
        valid: isValid,
      }, context);
    } else if (isValid) {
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
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose(`Checking usage for provider: ${provider}`);

    if (!ProviderFactory.list().includes(provider)) {
      CLIConfig.logError(`Unknown provider: ${provider}`);
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);
    await providerInstance.loadFromStorage();
    const currentKey = providerInstance.getCurrentKey();

    if (!currentKey) {
      CLIConfig.logError('No current key found');
      process.exit(1);
    }

    CLIConfig.logVerbose(`Fetching usage for key: ${currentKey.id}`);

    if (!CLIConfig.isJsonMode(context)) {
      console.log(chalk.blue(`Checking ${provider} usage...`));
    }

    const usage = await providerInstance.getUsage(currentKey.value);

    // JSON output mode
    if (CLIConfig.isJsonMode(context)) {
      const percentage = usage.max > 0 ? ((usage.used / usage.max) * 100).toFixed(1) : null;
      CLIConfig.output({
        provider,
        used: usage.used,
        max: usage.max,
        percentage: percentage ? parseFloat(percentage) : null,
        resetAt: usage.resetAt?.toISOString() || null,
      }, context);
      return;
    }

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
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose(`Configuring rotation strategy for provider: ${provider}`);

    if (!ProviderFactory.list().includes(provider)) {
      CLIConfig.logError(`Unknown provider: ${provider}`);
      process.exit(1);
    }

    const validStrategies = ['manual', 'quota', 'schedule'];
    if (!validStrategies.includes(options.strategy)) {
      CLIConfig.logError(`Invalid strategy: ${options.strategy}`);
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({
          success: false,
          error: `Invalid strategy: ${options.strategy}`,
          validStrategies,
        }, null, 2));
      } else {
        console.log(chalk.gray('Available strategies:'), validStrategies.join(', '));
      }
      process.exit(1);
    }

    const config = storage.getConfig();
    const threshold = parseFloat(options.threshold);

    if (options.strategy === 'quota' && (threshold < 0 || threshold > 1)) {
      CLIConfig.logError('Threshold must be between 0 and 1');
      process.exit(1);
    }

    config.rotation[provider] = {
      strategy: options.strategy,
      threshold: options.strategy === 'quota' ? threshold : undefined,
      cron: options.strategy === 'schedule' ? options.cron : undefined,
    };

    await storage.saveConfig(config);

    if (CLIConfig.isJsonMode(context)) {
      CLIConfig.output({
        success: true,
        provider,
        strategy: options.strategy,
        threshold: options.strategy === 'quota' ? threshold : undefined,
        cron: options.strategy === 'schedule' ? options.cron : undefined,
        message: `Configuration updated for ${provider}`,
      }, context);
    } else {
      console.log(chalk.green(`✓ Configuration updated for ${provider}`));
      console.log(chalk.gray(`  Strategy: ${options.strategy}`));
      if (options.strategy === 'quota') {
        console.log(chalk.gray(`  Threshold: ${(threshold * 100).toFixed(0)}%`));
      }
      if (options.strategy === 'schedule' && options.cron) {
        console.log(chalk.gray(`  Schedule: ${options.cron}`));
      }
    }
  });

// Sync command - sync current key to Claude settings
program
  .command('sync <provider>')
  .description('Sync current API key to Claude Code settings.json')
  .option('-p, --path <path>', 'Path to settings.json', 'C:\\Users\\安山\\.claude\\settings.json')
  .action(async (provider: string, options) => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose(`Syncing ${provider} API key to settings.json`);

    if (!ProviderFactory.list().includes(provider)) {
      CLIConfig.logError(`Unknown provider: ${provider}`);
      process.exit(1);
    }

    const providerInstance = ProviderFactory.create(provider, storage);
    await providerInstance.loadFromStorage();
    const currentKey = providerInstance.getCurrentKey();

    if (!currentKey) {
      CLIConfig.logError('No current key found');
      process.exit(1);
    }

    try {
      const fs = await import('fs/promises');
      const settingsPath = options.path;

      // Read current settings
      const settingsContent = await fs.readFile(settingsPath, 'utf8');
      const settings = JSON.parse(settingsContent);

      // Update the API key based on provider
      const envVarMap: Record<string, string> = {
        'anthropic': 'ANTHROPIC_AUTH_TOKEN',
        'openai': 'OPENAI_API_KEY',
        'google': 'GOOGLE_API_KEY',
        'zhipu': 'ANTHROPIC_AUTH_TOKEN',
        'moonshot': 'ANTHROPIC_AUTH_TOKEN',
        'minimax': 'ANTHROPIC_AUTH_TOKEN',
      };

      const envVar = envVarMap[provider];
      if (!envVar) {
        CLIConfig.logError(`Don't know how to sync ${provider} to settings.json`);
        process.exit(1);
      }

      if (!settings.env) {
        settings.env = {};
      }

      const oldKey = settings.env[envVar];
      settings.env[envVar] = currentKey.value;

      // Write back to settings.json
      await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2), 'utf8');

      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({
          success: true,
          provider,
          keyId: currentKey.id,
          envVar,
          oldKey,
          newKey: currentKey.value.slice(0, 10) + '...',
          message: `API key synced to settings.json`,
        }, context);
      } else {
        console.log(chalk.green(`✓ API key synced to settings.json`));
        console.log(chalk.gray(`  Provider: ${provider}`));
        console.log(chalk.gray(`  Key ID: ${currentKey.id}`));
        console.log(chalk.gray(`  Env Var: ${envVar}`));
        console.log();
        console.log(chalk.yellow('⚠ Restart Claude Code to apply changes'));
      }
    } catch (error) {
      CLIConfig.logError('Failed to sync to settings.json', error);
      process.exit(1);
    }
  });

// Daemon command group
const daemonCommand = program
  .command('daemon')
  .description('Daemon management commands (use daemon --help for subcommands)');

// Helper function to get daemon status from PID file
async function getDaemonStatus(): Promise<{ running: boolean; pid?: number; startTime?: Date } | null> {
  try {
    const { getPidFilePath } = await import('../config/paths.js');
    const pidFilePath = getPidFilePath();
    const pidData = await fs.readFile(pidFilePath, 'utf-8');
    const pid = parseInt(pidData.trim(), 10);

    // Check if process is running
    try {
      process.kill(pid, 0); // Signal 0 just checks if process exists
      const statFile = await import('../config/paths.js').then(m => m.getDaemonStatusFilePath());
      try {
        const statusData = await fs.readFile(statFile, 'utf-8');
        const status = JSON.parse(statusData);
        return { running: true, pid, startTime: new Date(status.startTime) };
      } catch {
        return { running: true, pid };
      }
    } catch {
      // Process not running, clean up stale PID file
      await fs.unlink(pidFilePath);
      return null;
    }
  } catch {
    return null;
  }
}

// Write daemon PID file
async function writeDaemonPid(pid: number, providers: string[]): Promise<void> {
  const { getPidFilePath, getDaemonStatusFilePath } = await import('../config/paths.js');
  await fs.writeFile(getPidFilePath(), pid.toString(), { mode: 0o600 });
  await fs.writeFile(getDaemonStatusFilePath(), JSON.stringify({
    pid,
    startTime: new Date().toISOString(),
    providers,
  }), { mode: 0o600 });
}

// Remove daemon PID file
async function removeDaemonPid(): Promise<void> {
  try {
    const { getPidFilePath, getDaemonStatusFilePath } = await import('../config/paths.js');
    await fs.unlink(getPidFilePath());
    await fs.unlink(getDaemonStatusFilePath());
  } catch {
    // Ignore errors if files don't exist
  }
}

// daemon start
daemonCommand
  .command('start')
  .description('Start the daemon in foreground')
  .option('-i, --interval <seconds>', 'Check interval in seconds', '60')
  .option('-l, --log-level <level>', 'Log level (debug|info|warn|error)', 'info')
  .option('-p, --providers <providers>', 'Comma-separated list of providers to monitor')
  .option('-d, --daemonize', 'Run as background daemon (Unix-only)')
  .action(async (options) => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    // Check if daemon is already running
    const existingStatus = await getDaemonStatus();
    if (existingStatus?.running) {
      const errorMsg = `Daemon is already running (PID: ${existingStatus.pid})`;
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({ success: false, error: errorMsg, pid: existingStatus.pid }, null, 2));
      } else {
        console.error(chalk.red('✗ ' + errorMsg));
        console.error(chalk.gray('Use: api-key-rotator daemon stop'));
      }
      process.exit(1);
    }

    CLIConfig.logVerbose('Starting daemon...');
    const logLevel = CLIConfig.getGlobalOptions().verbose ? 'debug' : options.logLevel;

    const { Daemon } = await import('../core/daemon.js');
    const daemon = new Daemon(storage, { logLevel });
    const providers = options.providers ? options.providers.split(',') : [];

    // Handle daemonize (background mode)
    if (options.daemonize) {
      if (process.platform === 'win32') {
        console.log(chalk.yellow('Background daemon mode is not supported on Windows'));
        console.log(chalk.gray('Use: api-key-rotator daemon start (runs in foreground)\n'));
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

      const childPid = child.pid;
      if (childPid === undefined) {
        throw new Error('Failed to start daemon: no PID assigned');
      }

      // Write PID file
      await writeDaemonPid(childPid, providers);

      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({
          success: true,
          pid: childPid,
          logFile,
          message: 'Daemon started in background',
        }, context);
      } else {
        console.log(chalk.green('✓ Daemon started in background'));
        console.log(chalk.gray(`  PID: ${childPid}`));
        console.log(chalk.gray(`  Logs: ${logFile}\n`));
        console.log(chalk.gray('Use: api-key-rotator daemon stop to stop it'));
      }
      process.exit(0);
    }

    // Foreground mode - write PID file for this process
    await writeDaemonPid(process.pid, providers);

    if (!CLIConfig.isJsonMode(context)) {
      console.log(chalk.blue.bold('\n🔄 API Key Rotator Daemon\n'));
      console.log(chalk.gray(`Check interval: ${options.interval}s`));
      console.log(chalk.gray(`Log level: ${logLevel}`));
      console.log(chalk.gray(`Providers: ${providers.length > 0 ? providers.join(', ') : 'all'}`));
      console.log(chalk.gray(`PID: ${process.pid}`));
      console.log(chalk.gray('Press Ctrl+C to stop\n'));
    }

    // Set up event listeners
    daemon.on('rotation', (event: any) => {
      CLIConfig.logVerbose(`Rotation event: ${event.provider} - ${event.success}`);
      if (!CLIConfig.isJsonMode(context)) {
        if (event.success) {
          console.log(chalk.green(`[${event.timestamp.toISOString()}] ✓ ${event.provider} rotated`));
        } else {
          console.log(chalk.red(`[${event.timestamp.toISOString()}] ✗ ${event.provider} rotation failed: ${event.reason}`));
        }
      }
    });

    daemon.on('error', (event: any) => {
      CLIConfig.logVerbose(`Error event: ${event.provider} - ${event.error}`);
      if (!CLIConfig.isJsonMode(context)) {
        console.log(chalk.red(`[${new Date().toISOString()}] ✗ Error in ${event.provider}: ${event.error}`));
      }
    });

    // Handle graceful shutdown
    const shutdownHandler = async () => {
      CLIConfig.logVerbose('Received shutdown signal, stopping daemon...');
      await removeDaemonPid();
      if (!CLIConfig.isJsonMode(context)) {
        console.log(chalk.yellow('\n\nStopping daemon...'));
      }
      await daemon.stop();
      process.exit(0);
    };

    process.on('SIGINT', shutdownHandler);
    process.on('SIGTERM', shutdownHandler);

    // Start the daemon
    await daemon.start({
      checkInterval: parseInt(options.interval, 10),
      logLevel,
      providers,
    });

    // Keep process alive
    await new Promise(() => {});
  });

// daemon stop
daemonCommand
  .command('stop')
  .description('Stop the running daemon')
  .action(async () => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());

    const status = await getDaemonStatus();
    if (!status?.running) {
      const errorMsg = 'Daemon is not running';
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({ success: false, error: errorMsg }, null, 2));
      } else {
        console.log(chalk.yellow('✗ Daemon is not running'));
      }
      process.exit(1);
    }

    if (!status.pid) {
      const errorMsg = 'Daemon PID not available';
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({ success: false, error: errorMsg }, null, 2));
      } else {
        console.log(chalk.yellow('✗ Daemon PID not available'));
      }
      process.exit(1);
    }

    // PID is now guaranteed to be defined after the check above
    const pid = status.pid;
    CLIConfig.logVerbose(`Stopping daemon (PID: ${pid})...`);

    try {
      // Try graceful shutdown first
      process.kill(pid, 'SIGTERM');

      // Wait a bit and check if it stopped
      await new Promise(resolve => setTimeout(resolve, 1000));

      try {
        process.kill(pid, 0);
        // Still running, force kill
        process.kill(pid, 'SIGKILL');
      } catch {
        // Process stopped
      }

      await removeDaemonPid();

      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({ success: true, message: 'Daemon stopped', pid }, context);
      } else {
        console.log(chalk.green(`✓ Daemon stopped (PID: ${pid})`));
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      if (CLIConfig.isJsonMode(context)) {
        console.log(JSON.stringify({ success: false, error: errorMsg }, null, 2));
      } else {
        console.log(chalk.red(`✗ Failed to stop daemon: ${errorMsg}`));
      }
      process.exit(1);
    }
  });

// daemon status
daemonCommand
  .command('status')
  .description('Show daemon status')
  .action(async () => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());

    const status = await getDaemonStatus();

    if (CLIConfig.isJsonMode(context)) {
      if (status?.running) {
        const uptime = status.startTime ? Date.now() - status.startTime.getTime() : 0;
        CLIConfig.output({
          running: true,
          pid: status.pid,
          startTime: status.startTime?.toISOString() || null,
          uptime: uptime,
          uptimeFormatted: formatUptime(uptime),
        }, context);
      } else {
        CLIConfig.output({ running: false }, context);
      }
      return;
    }

    console.log(chalk.bold('\nDaemon Status:\n'));

    if (status?.running) {
      const uptime = status.startTime ? Date.now() - status.startTime.getTime() : 0;
      console.log(`${chalk.green('✓')} Running`);
      console.log(`  PID: ${status.pid}`);
      if (status.startTime) {
        console.log(`  Started: ${status.startTime.toLocaleString()}`);
        console.log(`  Uptime: ${formatUptime(uptime)}`);
      }
    } else {
      console.log(`${chalk.red('✗')} Not running`);
      console.log(chalk.gray('\nStart with: api-key-rotator daemon start'));
    }
    console.log();
  });

// daemon health
daemonCommand
  .command('health')
  .description('Perform health check on all providers')
  .action(async () => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose('Performing health check...');

    if (!CLIConfig.isJsonMode(context)) {
      console.log(chalk.blue('Performing health check...\n'));
    }

    const { Daemon } = await import('../core/daemon.js');
    const daemon = new Daemon(storage, { logLevel: CLIConfig.getGlobalOptions().verbose ? 'debug' : 'info' });

    const healthResults = await daemon.healthCheck();
    const stats = await daemon.getUsageStats();

    // JSON output mode
    if (CLIConfig.isJsonMode(context)) {
      CLIConfig.output({
        healthCheck: healthResults,
        usageStats: stats,
        allHealthy: Object.values(healthResults).every(v => v),
      }, context);
      process.exit(Object.values(healthResults).every(v => v) ? 0 : 1);
    }

    console.log(chalk.bold('Health Check Results:\n'));

    let allHealthy = true;
    for (const [provider, isHealthy] of Object.entries(healthResults)) {
      const status = isHealthy ? chalk.green('✓ HEALTHY') : chalk.red('✗ UNHEALTHY');
      console.log(`  ${status} ${provider}`);
      if (!isHealthy) allHealthy = false;
    }

    console.log();

    // Also show usage stats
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
  });

// daemon check (run once and exit)
daemonCommand
  .command('check')
  .description('Run a single rotation check and exit')
  .option('-p, --providers <providers>', 'Comma-separated list of providers to check')
  .action(async (options) => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose('Running single check...');

    if (!CLIConfig.isJsonMode(context)) {
      console.log(chalk.blue('Running single check...\n'));
    }

    const { Daemon } = await import('../core/daemon.js');
    const daemon = new Daemon(storage, { logLevel: CLIConfig.getGlobalOptions().verbose ? 'debug' : 'info' });

    const rotations: Array<{ provider: string; success: boolean; reason?: string }> = [];

    daemon.on('rotation', (event: any) => {
      rotations.push({
        provider: event.provider,
        success: event.success,
        reason: event.reason,
      });
      if (!CLIConfig.isJsonMode(context)) {
        if (event.success) {
          console.log(chalk.green(`✓ ${event.provider} rotated`));
        } else {
          console.log(chalk.red(`✗ ${event.provider} rotation failed: ${event.reason}`));
        }
      }
    });

    const providers = options.providers ? options.providers.split(',') : [];
    await daemon.checkAndRotate(providers);

    const status = daemon.getStatus();

    if (CLIConfig.isJsonMode(context)) {
      CLIConfig.output({
        rotations,
        rotationsPerformed: status.rotationsPerformed,
        rotationsFailed: status.rotationsFailed,
      }, context);
    } else {
      console.log(chalk.gray(`\nRotations: ${status.rotationsPerformed}, Failed: ${status.rotationsFailed}`));
    }

    process.exit(0);
  });

// Helper function to format uptime
function formatUptime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return `${days}d ${hours % 24}h ${minutes % 60}m`;
  } else if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

// Providers command
program
  .command('providers')
  .description('List all available providers')
  .action(async () => {
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const providers = ProviderFactory.list();
    const storage = context.storage;

    CLIConfig.logVerbose('Listing available providers');

    // JSON output mode
    if (CLIConfig.isJsonMode(context)) {
      const providerInfo: Record<string, { displayName: string; baseUrl: string; defaultModel?: string }> = {};
      for (const provider of providers) {
        const info = ProviderFactory.create(provider, storage).getInfo();
        providerInfo[provider] = {
          displayName: info.displayName,
          baseUrl: info.baseUrl,
          defaultModel: info.defaultModel,
        };
      }
      CLIConfig.output({
        providers,
        total: providers.length,
        details: providerInfo,
      }, context);
      return;
    }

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
            { name: '✏️  Edit a key', value: 'edit' },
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

      if (action === 'edit') {
        const { provider } = await inquirer.prompt([
          {
            type: 'list',
            name: 'provider',
            message: 'Select provider:',
            choices: ProviderFactory.list(),
          },
        ]);

        const providerInstance = ProviderFactory.create(provider, storage);
        await providerInstance.loadFromStorage();
        const keys = providerInstance.listKeys();

        if (keys.length === 0) {
          console.log(chalk.yellow('\nNo keys to edit\n'));
          continue;
        }

        const { keyId } = await inquirer.prompt([
          {
            type: 'list',
            name: 'keyId',
            message: 'Select key to edit:',
            choices: keys.map((k) => ({
              name: `${k.id.slice(0, 16)}... (Priority: ${k.priority})${k.id === providerInstance.getCurrentKey()?.id ? ' [ACTIVE]' : ''}`,
              value: k.id,
            })),
          },
        ]);

        const { property } = await inquirer.prompt([
          {
            type: 'list',
            name: 'property',
            message: 'What to edit?',
            choices: [
              { name: 'Priority', value: 'priority' },
            ],
          },
        ]);

        if (property === 'priority') {
          const { priority } = await inquirer.prompt([
            {
              type: 'number',
              name: 'priority',
              message: 'Enter new priority (0-100):',
              default: keys.find(k => k.id === keyId)?.priority,
              validate: (input: number) => {
                if (isNaN(input) || input < 0 || input > 100) {
                  return 'Priority must be a number between 0 and 100';
                }
                return true;
              },
            },
          ]);

          try {
            await providerInstance.updateKeyPriority(keyId, priority);
            console.log(chalk.green(`\n✓ Key priority updated to ${priority}\n`));
          } catch (error) {
            console.error(chalk.red('\n✗ Failed to update key:'), error instanceof Error ? error.message : error, '\n');
          }
        }
        continue;
      }

      if (action === 'status') {
        const config = storage.getConfig();
        const providers = ProviderFactory.list();

        console.log(chalk.bold('\n📺 Status:\n'));

        for (const providerName of providers) {
          const providerInstance = ProviderFactory.create(providerName, storage);
          await providerInstance.loadFromStorage();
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
        await providerInstance.loadFromStorage();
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
          await providerInstance.loadFromStorage();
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
        await providerInstance.loadFromStorage();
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
        await providerInstance.loadFromStorage();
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
        await providerInstance.loadFromStorage();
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
        await providerInstance.loadFromStorage();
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
    const context = await CLIConfig.createContext(CLIConfig.getGlobalOptions());
    const { storage } = context;

    CLIConfig.logVerbose('Proxy configuration command');

    const config = storage.getConfig();

    if (options.clear) {
      CLIConfig.logVerbose('Clearing proxy configuration');
      config.global.proxy = undefined;
      await storage.saveConfig(config);
      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({ success: true, proxy: null, message: 'Proxy configuration cleared' }, context);
      } else {
        console.log(chalk.green('✓ Proxy configuration cleared'));
      }
      return;
    }

    if (options.set) {
      CLIConfig.logVerbose(`Setting proxy: ${options.set}`);
      config.global.proxy = options.set;
      await storage.saveConfig(config);
      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({ success: true, proxy: options.set, message: 'Proxy configured' }, context);
      } else {
        console.log(chalk.green('✓ Proxy configured:'), chalk.gray(options.set));
      }
      return;
    }

    if (options.test) {
      const proxyUrl = config.global.proxy;
      if (!proxyUrl) {
        if (CLIConfig.isJsonMode(context)) {
          CLIConfig.output({ success: false, message: 'No proxy configured' }, context);
        } else {
          console.log(chalk.yellow('No proxy configured'));
        }
        return;
      }

      CLIConfig.logVerbose(`Testing proxy: ${proxyUrl}`);

      if (!CLIConfig.isJsonMode(context)) {
        console.log(chalk.blue(`Testing proxy: ${proxyUrl}...`));
      }

      const { testProxyConnection, parseProxyConfig } = await import('../core/proxy.js');
      const proxyConfig = parseProxyConfig(proxyUrl);

      if (!proxyConfig) {
        if (CLIConfig.isJsonMode(context)) {
          CLIConfig.output({ success: false, message: 'Invalid proxy configuration' }, context);
        } else {
          console.log(chalk.red('✗ Invalid proxy configuration'));
        }
        return;
      }

      const isConnected = await testProxyConnection(proxyConfig);

      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({ success: isConnected, proxy: proxyUrl, connected: isConnected }, context);
      } else if (isConnected) {
        console.log(chalk.green('✓ Proxy connection successful'));
      } else {
        console.log(chalk.red('✗ Proxy connection failed'));
      }
      return;
    }

    // Show current proxy configuration
    if (config.global.proxy) {
      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({ proxy: config.global.proxy }, context);
      } else {
        console.log(chalk.bold('\nProxy Configuration:\n'));
        console.log(`  URL: ${chalk.cyan(config.global.proxy)}`);
        console.log();
      }
    } else {
      if (CLIConfig.isJsonMode(context)) {
        CLIConfig.output({ proxy: null }, context);
      } else {
        console.log(chalk.gray('\nNo proxy configured\n'));
      }
    }
  });

program.parse();
