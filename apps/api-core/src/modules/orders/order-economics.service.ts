import { Injectable } from '@nestjs/common';
import { ParticipationRole, Prisma, SalesChannel } from '@prisma/client';

@Injectable()
export class OrderEconomicsService {
  calculate(params: {
    subtotalAmount: Prisma.Decimal;
    channel: SalesChannel;
    franchiseCompanyId: string;
    franchiseId: string;
    platformCompanyId: string;
  }) {
    const franchisePercentage = params.channel === SalesChannel.ONLINE ? 0.1 : 0.05;
    const platformPercentage = params.channel === SalesChannel.ONLINE ? 0.02 : 0.01;

    const franchiseAmount = params.subtotalAmount.mul(franchisePercentage).toDecimalPlaces(2);
    const platformAmount = params.subtotalAmount.mul(platformPercentage).toDecimalPlaces(2);

    return [
      {
        role: ParticipationRole.FRANCHISE_TERRITORIAL,
        percentage: new Prisma.Decimal(franchisePercentage.toFixed(4)),
        amount: franchiseAmount,
        franchiseId: params.franchiseId,
        companyId: params.franchiseCompanyId,
      },
      {
        role: ParticipationRole.PLATFORM_ORCHESTRATION,
        percentage: new Prisma.Decimal(platformPercentage.toFixed(4)),
        amount: platformAmount,
        companyId: params.platformCompanyId,
      },
    ];
  }
}
