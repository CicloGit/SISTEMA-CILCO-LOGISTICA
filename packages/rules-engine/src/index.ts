import { Rule } from './engine';
import { franchiseTerritoryRule, FranchiseTerritoryInput } from './rules/franchise-territory.rule';
import { logisticsWeightRule, LogisticsWeightContext, LogisticsWeightInput } from './rules/logistics-weight.rule';
import { orderRoutingRule, OrderRoutingContext, OrderRoutingInput } from './rules/order-routing.rule';
import { stockValidationRule, StockValidationContext, StockValidationInput } from './rules/stock-validation.rule';

export * from './engine';
export * from './rules/order-routing.rule';
export * from './rules/stock-validation.rule';
export * from './rules/logistics-weight.rule';
export * from './rules/franchise-territory.rule';

export type CicloRuleInput =
  | OrderRoutingInput
  | StockValidationInput
  | LogisticsWeightInput
  | FranchiseTerritoryInput;

export type CicloRuleContext =
  | OrderRoutingContext
  | StockValidationContext
  | LogisticsWeightContext
  | Record<string, never>;

export const cicloRules: Array<Rule<CicloRuleInput, CicloRuleContext, unknown>> = [
  orderRoutingRule as Rule<CicloRuleInput, CicloRuleContext, unknown>,
  stockValidationRule as Rule<CicloRuleInput, CicloRuleContext, unknown>,
  logisticsWeightRule as Rule<CicloRuleInput, CicloRuleContext, unknown>,
  franchiseTerritoryRule as Rule<CicloRuleInput, CicloRuleContext, unknown>,
];
