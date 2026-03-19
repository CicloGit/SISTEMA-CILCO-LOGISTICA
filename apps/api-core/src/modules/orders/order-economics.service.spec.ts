import { Prisma, SalesChannel } from '@prisma/client';
import { OrderEconomicsService } from './order-economics.service';

describe('OrderEconomicsService', () => {
  let service: OrderEconomicsService;

  beforeEach(() => {
    service = new OrderEconomicsService();
  });

  it('should distribute participation for online order', () => {
    const result = service.calculate({
      subtotalAmount: new Prisma.Decimal(1000),
      channel: SalesChannel.ONLINE,
      franchiseCompanyId: 'company-franchise',
      franchiseId: 'franchise-1',
      platformCompanyId: 'company-platform',
    });

    expect(result).toHaveLength(2);
    expect(result[0].percentage.toString()).toBe('0.1');
    expect(result[0].amount.toString()).toBe('100');
    expect(result[1].percentage.toString()).toBe('0.02');
    expect(result[1].amount.toString()).toBe('20');
  });
});
