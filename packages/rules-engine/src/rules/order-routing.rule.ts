import { Rule } from '../engine';

export interface OrderRoutingInput {
  channel: 'ONLINE' | 'OFFLINE';
  customerRegion: string;
}

export interface OrderRoutingContext {
  findFranchiseByTerritory: (region: string) => string | null;
}

export const orderRoutingRule: Rule<OrderRoutingInput, OrderRoutingContext, string | null> = {
  name: 'ONLINE_ORDER_BIND_FRANCHISE',
  when: (order) => order.channel === 'ONLINE',
  then: (order, context) => context.findFranchiseByTerritory(order.customerRegion),
};
