# Contributing to API Key Rotator

Thank you for your interest in contributing to the API Key Rotator project! This document provides guidelines and instructions for contributing.

---

## Table of Contents

1. [Code of Conduct](#code-of-conduct)
2. [Getting Started](#getting-started)
3. [Development Workflow](#development-workflow)
4. [Coding Standards](#coding-standards)
5. [Adding a New Provider](#adding-a-new-provider)
6. [Testing Guidelines](#testing-guidelines)
7. [Documentation](#documentation)
8. [Pull Request Process](#pull-request-process)
9. [Reporting Issues](#reporting-issues)

---

## Code of Conduct

- Be respectful and inclusive
- Provide constructive feedback
- Focus on what is best for the community
- Show empathy towards other community members

---

## Getting Started

### Prerequisites

- **Node.js**: >= 18.0.0
- **npm**: >= 9.0.0
- **Git**: Latest version

### Development Setup

```bash
# 1. Fork the repository on GitHub

# 2. Clone your fork
git clone https://github.com/YOUR_USERNAME/api-key-rotator.git
cd api-key-rotator

# 3. Install dependencies
npm install

# 4. Build the project
npm run build

# 5. Run tests
npm test

# 6. Link for local testing
npm link
```

### Development Commands

```bash
# Build the project
npm run build

# Watch mode for development
npm run dev

# Run tests
npm test

# Run tests in watch mode
npm test -- --watch

# Run tests with coverage
npm test -- --coverage

# Run linter
npm run lint

# Format code
npm run format

# Run CLI locally
api-key-rotator --help
```

---

## Development Workflow

1. **Create a branch** for your work:
   ```bash
   git checkout -b feature/your-feature-name
   # or
   git checkout -b fix/your-bug-fix
   ```

2. **Make your changes** following the coding standards

3. **Test your changes**:
   ```bash
   npm test
   npm run lint
   ```

4. **Commit your changes** with a clear message:
   ```bash
   git commit -m "feat: add support for new provider"
   # or
   git commit -m "fix: resolve key rotation issue in quota strategy"
   ```

5. **Push to your fork**:
   ```bash
   git push origin feature/your-feature-name
   ```

6. **Create a Pull Request** on GitHub

---

## Coding Standards

### TypeScript Guidelines

- Use **TypeScript 5.3+** strict mode
- All public APIs must have **JSDoc comments**
- Use **explicit return types** for public methods
- Prefer **const** over **let**
- Use **arrow functions** for callbacks
- Avoid **any** types - use **unknown** if necessary

### Naming Conventions

- **Files**: kebab-case (`api-client.ts`, `key-rotator.ts`)
- **Classes**: PascalCase (`ApiKeyRotator`, `HttpClient`)
- **Functions/Methods**: camelCase (`validateKey()`, `rotateKeys()`)
- **Constants**: UPPER_SNAKE_CASE (`MAX_RETRY_ATTEMPTS`)
- **Interfaces**: PascalCase (`ProviderConfig`, `ApiKey`)
- **Types**: PascalCase (`RotationStrategy`, `UsageInfo`)

### Code Style

- **Indentation**: 2 spaces (no tabs)
- **Quotes**: Single quotes for strings
- **Semicolons**: Required
- **Line length**: Max 100 characters
- **Trailing commas**: Required in multi-line arrays/objects

### Example

```typescript
/**
 * Validates an API key by making a test request
 * @param key - The API key to validate
 * @returns Promise that resolves to true if the key is valid
 * @throws NetworkError if the request fails
 */
export async function validateKey(key: string): Promise<boolean> {
  try {
    const response = await fetch(getValidationUrl(), {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${key}`,
      },
    });

    return response.ok;
  } catch (error) {
    throw new NetworkError(
      NetworkErrorType.CONNECTION_FAILED,
      'Failed to validate API key',
      error
    );
  }
}
```

---

## Adding a New Provider

This guide shows how to add support for a new AI service provider.

### Step 1: Create the Provider Class

Create a new file in `src/providers/` directory:

```typescript
// src/providers/newprovider.ts

import { BaseProvider } from '../core/base-provider.js';
import { ProviderInfo } from '../core/provider.js';
import { SecureStorage } from '../core/storage.js';

/**
 * NewProvider AI Service Implementation
 * @example
 * ```typescript
 * const provider = new NewProvider(storage);
 * await provider.addKey('sk-newprovider-xxx');
 * ```
 */
export class NewProvider extends BaseProvider {
  /**
   * Creates a new NewProvider instance
   * @param storage - Secure storage for API keys
   */
  constructor(storage: SecureStorage) {
    const info: ProviderInfo = {
      name: 'newprovider',
      displayName: 'NewProvider AI',
      baseUrl: 'https://api.newprovider.com',
      documentation: 'https://docs.newprovider.com',
      defaultModel: 'newprovider-model-v1',
      supportedFeatures: [
        'streaming',
        'function-calling',
        'vision',
      ],
    };
    super('newprovider', storage, info);
  }

  /**
   * Validates a NewProvider API key
   * @param key - The API key to validate
   * @returns Promise that resolves to true if the key is valid
   */
  async validateKey(key: string): Promise<boolean> {
    try {
      const response = await fetch('https://api.newprovider.com/v1/validate', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ test: true }),
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Gets the default quota for NewProvider
   * @returns The default quota limit
   * @protected
   */
  protected getDefaultQuota(): number {
    return 1000000; // 1M tokens
  }
}
```

### Step 2: Export the Provider

Add to `src/providers/index.ts`:

```typescript
import { NewProvider } from './newprovider.js';

export { NewProvider };

// In ProviderFactory.providers Map
['newprovider', (storage) => new NewProvider(storage)],
```

### Step 3: Add Environment Variable Mapping

Update environment variable mappings in documentation and CLI:

| Provider | Environment Variable |
|----------|---------------------|
| newprovider | `NEWPROVIDER_API_KEY` |

### Step 4: Write Tests

Create `src/providers/__tests__/newprovider.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from '@jest/globals';
import { NewProvider } from '../newprovider.js';
import { SecureStorage } from '../../core/storage.js';

describe('NewProvider', () => {
  let provider: NewProvider;
  let storage: SecureStorage;

  beforeEach(() => {
    storage = new SecureStorage('test-password');
    provider = new NewProvider(storage);
  });

  describe('validateKey', () => {
    it('should validate a correct API key', async () => {
      const isValid = await provider.validateKey('valid-key');
      expect(isValid).toBe(true);
    });

    it('should reject an invalid API key', async () => {
      const isValid = await provider.validateKey('invalid-key');
      expect(isValid).toBe(false);
    });
  });

  describe('getDefaultQuota', () => {
    it('should return the default quota', () => {
      const quota = provider['getDefaultQuota']();
      expect(quota).toBe(1000000);
    });
  });
});
```

### Step 5: Update Documentation

Update the following files:
- `README.md` - Add provider to the list
- `USER_GUIDE.md` - Add usage examples
- `src/providers/index.ts` - Export the new provider

---

## Testing Guidelines

### Test Structure

```
src/
├── core/
│   ├── __tests__/
│   │   ├── rotator.test.ts
│   │   └── storage.test.ts
├── providers/
│   ├── __tests__/
│   │   ├── anthropic.test.ts
│   │   └── openai.test.ts
└── config/
    └── __tests__/
        ├── crypto.test.ts
        └── store.test.ts
```

### Writing Tests

- Use **Jest** as the testing framework
- Test files should be co-located with source files in `__tests__` directories
- Test file names: `*.test.ts`
- Follow the **AAA pattern** (Arrange, Act, Assert)

### Test Categories

1. **Unit Tests**: Test individual functions/classes
2. **Integration Tests**: Test module interactions
3. **E2E Tests**: Test complete workflows

### Example Test

```typescript
describe('ApiKeyRotator', () => {
  describe('rotate', () => {
    it('should rotate to the next available key', async () => {
      // Arrange
      const rotator = new ApiKeyRotator(config);
      await rotator.addKey('key1', 1);
      await rotator.addKey('key2', 2);

      // Act
      const result = await rotator.rotate();

      // Assert
      expect(result.success).toBe(true);
      expect(result.newKeyId).toBeDefined();
    });

    it('should fail when no keys are available', async () => {
      // Arrange
      const rotator = new ApiKeyRotator(config);

      // Act
      const result = await rotator.rotate();

      // Assert
      expect(result.success).toBe(false);
      expect(result.reason).toContain('No available keys');
    });
  });
});
```

### Test Coverage

- Aim for **80%+ code coverage**
- All public methods must have tests
- Edge cases and error conditions must be tested

### Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test -- newprovider.test.ts

# Run tests in watch mode
npm test -- --watch

# Run tests with coverage
npm test -- --coverage

# Run tests matching a pattern
npm test -- --testNamePattern="validateKey"
```

---

## Documentation

### Code Documentation

All public APIs must have JSDoc comments:

```typescript
/**
 * Adds a new API key to the provider
 * @param key - The API key to add
 * @param priority - The priority level (lower = higher priority)
 * @returns Promise that resolves when the key is added
 * @throws {Error} if the key is invalid
 * @example
 * ```typescript
 * await provider.addKey('sk-ant-xxx', 1);
 * ```
 */
async addKey(key: string, priority = 0): Promise<void> {
  // ...
}
```

### Documentation Files

- **README.md**: User-facing documentation
- **USER_GUIDE.md**: Detailed usage guide
- **CONTRIBUTING.md**: This file
- **ARCHITECTURE.md**: System architecture (to be added)

### When to Update Documentation

- When adding new features
- When changing behavior
- When deprecating functionality
- When fixing bugs affecting users

---

## Pull Request Process

### Before Submitting

1. **Run all tests**: `npm test`
2. **Run linter**: `npm run lint`
3. **Format code**: `npm run format`
4. **Build project**: `npm run build`
5. **Update documentation** if needed

### Pull Request Title

Use conventional commit format:

- `feat:` - New feature
- `fix:` - Bug fix
- `docs:` - Documentation changes
- `test:` - Test changes
- `refactor:` - Code refactoring
- `chore:` - Build/config changes
- `perf:` - Performance improvements

### Pull Request Description

Include:

```markdown
## Summary
Brief description of changes

## Changes
- Change 1
- Change 2

## Testing
- [ ] Unit tests added/updated
- [ ] Manual testing performed
- [ ] All tests passing

## Checklist
- [ ] Code follows style guidelines
- [ ] Documentation updated
- [ ] No new warnings
- [ ] Tests added/updated
```

### Review Process

1. Automated checks must pass
2. At least one maintainer approval required
3. Address review comments
4. Squash commits if requested
5. PR will be merged when approved

---

## Reporting Issues

### Bug Reports

Include:

- **Description**: Clear description of the bug
- **Steps to reproduce**: Minimal reproduction
- **Expected behavior**: What should happen
- **Actual behavior**: What actually happens
- **Environment**: OS, Node version, CLI version
- **Logs**: Relevant error messages

### Feature Requests

Include:

- **Use case**: Why this feature is needed
- **Proposed solution**: How it should work
- **Alternatives**: Other approaches considered
- **Impact**: Who would benefit

---

## Getting Help

- **GitHub Issues**: For bugs and feature requests
- **Discussions**: For questions and ideas
- **Documentation**: Check existing docs first

---

## License

By contributing, you agree that your contributions will be licensed under the **MIT License**.

---

Thank you for contributing to API Key Rotator!
