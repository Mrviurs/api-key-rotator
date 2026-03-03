/**
 * API Key Rotator - Main Entry Point
 */

export * from './core/provider.js';
export * from './core/base-provider.js';
export * from './core/rotator.js';
export * from './core/storage.js';
export * from './core/env-injector.js';
export * from './core/proxy.js';
export * from './providers/index.js';
export * from './strategies/schedule.js';
export * from './strategies/quota.js';
export * from './strategies/manual.js';
export * from './config/index.js';

// Re-export commonly used types
export type {
  ApiKey,
  Provider,
  ProviderInfo,
  ProviderFeature,
  ProviderConfig,
  RotationStrategy,
  RotationResult,
  UsageInfo,
} from './core/provider.js';
export type {
  RotationStrategyConfig,
  RotationContext,
  RotatorEngine,
} from './core/rotator.js';
export type { SecureStorage, StoredConfig } from './core/storage.js';
export type { ExportFormat, ExportOptions } from './core/env-injector.js';
export { BaseProvider } from './core/base-provider.js';
export { ProviderFactory } from './providers/index.js';
export { EnvInjector } from './core/env-injector.js';
