/**
 * Rotation Engine
 * Handles key rotation logic and strategy execution
 */

import { Provider, RotationStrategy, RotationResult } from './provider.js';

export interface RotationStrategyConfig {
  strategy: RotationStrategy;
  threshold?: number; // For quota-based (0-1)
  cron?: string; // For schedule-based
}

export interface RotationContext {
  provider: Provider;
  config: RotationStrategyConfig;
  lastRotation?: Date;
}

export class RotatorEngine {
  private strategies: Map<RotationStrategy, RotationStrategyHandler>;

  constructor() {
    this.strategies = new Map();
    this.registerDefaultStrategies();
  }

  /**
   * Register a custom rotation strategy
   */
  registerStrategy(
    name: RotationStrategy,
    handler: RotationStrategyHandler
  ): void {
    this.strategies.set(name, handler);
  }

  /**
   * Execute rotation for a provider
   */
  async rotate(context: RotationContext): Promise<RotationResult> {
    const { provider, config } = context;
    const handler = this.strategies.get(config.strategy);

    if (!handler) {
      return {
        success: false,
        reason: `Unknown rotation strategy: ${config.strategy}`,
        timestamp: new Date(),
      };
    }

    // Check if rotation is needed
    const shouldRotate = await handler.shouldRotate(context);

    if (!shouldRotate) {
      return {
        success: false,
        reason: 'Rotation conditions not met',
        timestamp: new Date(),
      };
    }

    // Execute rotation
    try {
      const result = await provider.rotate();
      return result;
    } catch (error) {
      return {
        success: false,
        reason: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date(),
      };
    }
  }

  /**
   * Check if rotation is needed without executing
   */
  async shouldRotate(context: RotationContext): Promise<boolean> {
    const { config } = context;
    const handler = this.strategies.get(config.strategy);
    return handler ? handler.shouldRotate(context) : false;
  }

  private registerDefaultStrategies(): void {
    this.strategies.set('manual', {
      shouldRotate: async () => false, // Manual rotation only
      execute: async (ctx) => ctx.provider.rotate(),
    });

    this.strategies.set('quota', {
      shouldRotate: async (ctx) => {
        const currentKey = ctx.provider.getCurrentKey();
        if (!currentKey?.quota) return false;

        const threshold = ctx.config.threshold ?? 0.9;
        const usageRatio = currentKey.quota.used / currentKey.quota.max;
        return usageRatio >= threshold;
      },
      execute: async (ctx) => ctx.provider.rotate(),
    });

    this.strategies.set('schedule', {
      shouldRotate: async () => true, // Always rotate when called
      execute: async (ctx) => ctx.provider.rotate(),
    });
  }
}

export interface RotationStrategyHandler {
  shouldRotate(context: RotationContext): Promise<boolean>;
  execute?(context: RotationContext): Promise<RotationResult>;
}
