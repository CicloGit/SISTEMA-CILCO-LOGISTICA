import { Rule } from '../engine';

export type DeliveryMode = 'MOTORBIKE' | 'VAN' | 'TRUCK' | 'REFRIGERATED_TRUCK';

export interface LogisticsWeightInput {
  totalWeightKg: number;
  mode: DeliveryMode;
}

export interface LogisticsWeightContext {
  maxWeightByMode?: Record<DeliveryMode, number>;
}

export interface LogisticsWeightResult {
  allowed: boolean;
  maxAllowedKg: number;
  reason?: string;
}

const DEFAULT_MAX_WEIGHT_BY_MODE: Record<DeliveryMode, number> = {
  MOTORBIKE: 20,
  VAN: 450,
  TRUCK: 14000,
  REFRIGERATED_TRUCK: 11000,
};

export const logisticsWeightRule: Rule<
  LogisticsWeightInput,
  LogisticsWeightContext,
  LogisticsWeightResult
> = {
  name: 'LOGISTICS_WEIGHT_LIMIT',
  when: (input) => input.totalWeightKg > 0,
  then: (input, context) => {
    const maxWeightByMode = context.maxWeightByMode ?? DEFAULT_MAX_WEIGHT_BY_MODE;
    const maxAllowedKg = maxWeightByMode[input.mode];
    const allowed = input.totalWeightKg <= maxAllowedKg;

    return {
      allowed,
      maxAllowedKg,
      reason: allowed ? undefined : `Weight exceeds limit for mode ${input.mode}.`,
    };
  },
};
