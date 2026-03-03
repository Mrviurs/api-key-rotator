# Secure Storage Module

The secure storage module provides encrypted storage for API keys and configuration data using AES-256-GCM encryption.

## Features

- **AES-256-GCM Encryption**: Industry-standard authenticated encryption
- **Cross-platform**: Works on macOS, Windows, and Linux
- **PBKDF2 Key Derivation**: Secure password-based key derivation with 100,000 iterations
- **Platform-specific Paths**:
  - macOS: `~/Library/Application Support/api-key-rotator/`
  - Windows: `%APPDATA%/api-key-rotator/`
  - Linux: `~/.config/api-key-rotator/`

## Usage

### Creating a Config Store

```typescript
import { createConfigStore } from '@claude-code/api-key-rotator/config';

// Create or load a configuration store
const store = await createConfigStore('your-encryption-password');
```

### Managing Global Configuration

```typescript
// Get global config
const globalConfig = store.getGlobalConfig();

// Update global config
store.updateGlobalConfig({
  checkInterval: 600,
  proxy: 'http://proxy.example.com:8080',
  logLevel: 'debug',
});

// Save changes
await store.save();
```

### Managing Provider Configuration

```typescript
// Set provider config
store.setProviderConfig('anthropic', {
  keys: [
    {
      id: 'key-1',
      value: 'sk-ant-xxx1',
      priority: 1,
      createdAt: new Date(),
    },
    {
      id: 'key-2',
      value: 'sk-ant-xxx2',
      priority: 2,
      createdAt: new Date(),
    },
  ],
  strategy: 'schedule',
  currentKeyId: 'key-1',
  strategyParams: {
    scheduleInterval: 3600, // Rotate every hour
  },
});

// Get provider config
const providerConfig = store.getProviderConfig('anthropic');

// Check if provider exists
if (store.hasProvider('anthropic')) {
  // Provider exists
}

// Remove provider
store.removeProviderConfig('anthropic');

// Get all provider names
const providers = store.getProviderNames();
```

### Import/Export Configuration

```typescript
// Export for backup
const backupJson = await store.export();

// Import from backup
await store.import(backupJson);
await store.save();
```

### Password Management

```typescript
// Validate current password
const isValid = await store.validatePassword();

// Change password
await store.changePassword('new-password');
await store.save();
```

### Deleting Configuration

```typescript
// Delete the configuration file
await store.delete();
```

## Security Considerations

1. **Password Protection**: Never hardcode passwords. Use environment variables or secure prompt.
2. **File Permissions**: Configuration files are set to user read/write only (600 on Unix).
3. **Backup**: Always keep encrypted backups of your configuration.
4. **Password Recovery**: There is no password recovery mechanism. If you lose your password, you lose access to your API keys.

## Error Handling

```typescript
try {
  const store = await createConfigStore(password);
  // ... use store
} catch (error) {
  if (error.message.includes('Invalid password')) {
    console.error('Incorrect password provided');
  } else if (error.message.includes('corrupted')) {
    console.error('Configuration file is corrupted');
  } else {
    console.error('Error:', error.message);
  }
}
```

## Testing

Run the unit tests:

```bash
npm test -- src/config
```

## API Reference

### Classes

- `ConfigStore`: Main configuration storage class

### Functions

- `createConfigStore(password: string): Promise<ConfigStore>`: Create and initialize a config store
- `getConfigDir(): string`: Get platform-specific config directory
- `getDataFilePath(): string`: Get encrypted data file path
- `encrypt(plaintext: string, password: string): Promise<string>`: Encrypt data
- `decrypt(encryptedJson: string, password: string): Promise<string>`: Decrypt data

### Types

- `AppConfig`: Complete application configuration
- `ProviderConfigStorage`: Provider-specific configuration
- `GlobalConfig`: Global application settings
- `EncryptedData`: Encrypted data format
