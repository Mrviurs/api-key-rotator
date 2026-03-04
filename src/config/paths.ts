/**
 * Cross-platform path management for API Key Rotator
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

/**
 * Application name for directory naming
 */
const APP_NAME = 'api-key-rotator';

/**
 * Get the platform-specific configuration directory
 */
export function getConfigDir(): string {
  const platform = os.platform();
  const homeDir = os.homedir();

  switch (platform) {
    case 'darwin':
      // macOS: ~/Library/Application Support/api-key-rotator
      return path.join(homeDir, 'Library', 'Application Support', APP_NAME);

    case 'win32':
      // Windows: %APPDATA%/api-key-rotator
      const appData = process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming');
      return path.join(appData, APP_NAME);

    default:
      // Linux and others: ~/.config/api-key-rotator
      const configDir = process.env.XDG_CONFIG_HOME || path.join(homeDir, '.config');
      return path.join(configDir, APP_NAME);
  }
}

/**
 * Ensure the configuration directory exists, create if not
 */
export async function ensureConfigDir(): Promise<string> {
  const configDir = getConfigDir();

  try {
    await fs.access(configDir);
  } catch {
    await fs.mkdir(configDir, { recursive: true, mode: 0o700 });
  }

  return configDir;
}

/**
 * Get the main configuration file path
 */
export function getConfigFilePath(): string {
  return path.join(getConfigDir(), 'config.json');
}

/**
 * Get the encrypted data file path
 */
export function getDataFilePath(): string {
  return path.join(getConfigDir(), 'data.enc');
}

/**
 * Get the log file path
 */
export function getLogFilePath(): string {
  return path.join(getConfigDir(), 'rotator.log');
}

/**
 * Get the daemon PID file path
 */
export function getPidFilePath(): string {
  return path.join(getConfigDir(), 'daemon.pid');
}

/**
 * Get the daemon status file path
 */
export function getDaemonStatusFilePath(): string {
  return path.join(getConfigDir(), 'daemon-status.json');
}

/**
 * Check if configuration exists
 */
export async function configExists(): Promise<boolean> {
  try {
    await fs.access(getDataFilePath());
    return true;
  } catch {
    return false;
  }
}

/**
 * Secure file permissions (user read/write only)
 */
export async function secureFile(filePath: string): Promise<void> {
  const platform = os.platform();

  if (platform !== 'win32') {
    // On Unix-like systems, set file permissions to 600 (user read/write only)
    try {
      await fs.chmod(filePath, 0o600);
    } catch {
      // Ignore permission errors
    }
  }
}
