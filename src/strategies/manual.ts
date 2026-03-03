/**
 * Manual Rotation Strategy
 * Only rotates when explicitly triggered by the user
 */

import { RotationStrategyConfig, RotationContext } from '../core/rotator.js';

export interface ManualStrategyConfig extends RotationStrategyConfig {
  strategy: 'manual';
}

export class ManualStrategy {
  /**
   * Manual strategy never auto-rotates
   */
  static async shouldRotate(): Promise<boolean> {
    return false;
  }

  /**
   * Execute manual rotation
   */
  static async execute(context: RotationContext) {
    return context.provider.rotate();
  }
}
