/**
 * Time-based Rotation Strategy
 * Rotates keys based on a cron schedule
 */

import { RotationStrategyConfig, RotationContext } from '../core/rotator.js';

export interface ScheduleStrategyConfig extends RotationStrategyConfig {
  strategy: 'schedule';
  cron: string;
}

export class ScheduleStrategy {
  /**
   * Parse a cron expression to determine if rotation should occur
   */
  static shouldRotate(context: RotationContext): boolean {
    const config = context.config as ScheduleStrategyConfig;
    const cronExpression = config.cron;

    // This would use a cron library to check if current time matches
    // For now, we'll trigger rotation when explicitly called
    return true;
  }

  /**
   * Validate a cron expression
   */
  static validateCron(cron: string): boolean {
    // Basic validation: 5 or 6 parts separated by spaces
    const parts = cron.trim().split(/\s+/);
    return parts.length === 5 || parts.length === 6;
  }

  /**
   * Get next rotation time based on cron expression
   */
  static getNextRotation(cron: string): Date {
    // This would calculate the next scheduled rotation
    // For now, return a placeholder
    return new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours from now
  }
}
