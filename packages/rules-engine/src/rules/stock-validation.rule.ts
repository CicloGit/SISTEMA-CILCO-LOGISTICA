import { Rule } from '../engine';

export interface StockValidationInput {
  requestedQuantity: number;
  safetyStock?: number;
}

export interface StockValidationContext {
  availableQuantity: number;
}

export interface StockValidationResult {
  approved: boolean;
  reservableQuantity: number;
  reason?: string;
}

export const stockValidationRule: Rule<
  StockValidationInput,
  StockValidationContext,
  StockValidationResult
> = {
  name: 'STOCK_VALIDATION',
  when: (input) => input.requestedQuantity > 0,
  then: (input, context) => {
    const safetyStock = input.safetyStock ?? 0;
    const reservableQuantity = Math.max(0, context.availableQuantity - safetyStock);
    const approved = reservableQuantity >= input.requestedQuantity;

    return {
      approved,
      reservableQuantity,
      reason: approved ? undefined : 'Insufficient stock after safety reserve.',
    };
  },
};
