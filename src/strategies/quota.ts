/**
 * Quota-based Rotation Strategy
 * Rotates keys when they reach a certain percentage of their quota
 */

import { RotationStrategyConfig, RotationContext } from '../core/rotator.js';

export interface QuotaStrategyConfig extends RotationStrategyConfig {
  strategy: 'quota';
  threshold: number; // 0-1, e.g., 0.9 for 90%
}

export class QuotaStrategy {
  /**
   * Check if rotation should occur based on quota usage
   */
  static async shouldRotate(context: RotationContext): Promise<boolean> {
    const config = context.config as QuotaStrategyConfig;
    const threshold = config.threshold ?? 0.9;
    const currentKey = context.provider.getCurrentKey();

    if (!currentKey?.quota) {
      return false;
    }

    const usageRatio = currentKey.quota.used / currentKey.quota.max;
    return usageRatio >= threshold;
  }

  /**
   * Get remaining quota as a percentage
   */
  static getRemainingPercentage(context: RotationContext): number {
    const currentKey = context.provider.getCurrentKey();

    if (!currentKey?.quota) {
      return 100;
    }

    return ((currentKey.quota.max - currentKey.quota.used) / currentKey.quota.max) * 100;
  }

  /**
   * Validate threshold value
   */
  static validateThreshold(threshold: number): boolean {
    return threshold >= 0 && threshold <= 1;
  }
}
