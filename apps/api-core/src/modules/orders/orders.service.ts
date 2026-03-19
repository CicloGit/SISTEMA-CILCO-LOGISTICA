import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CompanyType,
  CurrencyCode,
  OperationalEventStatus,
  OperationalRiskLevel,
  OrderStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { OrderRoutingService } from '../order-routing/order-routing.service';
import { PricingService } from '../pricing/pricing.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrderEconomicsService } from './order-economics.service';
import { OrdersRepository } from './orders.repository';

@Injectable()
export class OrdersService {
  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly pricingService: PricingService,
    private readonly orderRoutingService: OrderRoutingService,
    private readonly orderEconomicsService: OrderEconomicsService,
    private readonly prisma: PrismaService,
  ) {}

  async create(dto: CreateOrderDto, user?: AuthenticatedUser) {
    if (dto.items.length === 0) {
      throw new BadRequestException('Order must have at least one item.');
    }

    if (user?.role === 'CUSTOMER') {
      this.authorizationScopeService.assertOwnCompany(
        user,
        dto.customerCompanyId,
        'Customer company is outside the user scope.',
      );
    }

    await this.assertCustomerCompany(dto.customerCompanyId);

    const routing = await this.orderRoutingService.resolveOrderContext({
      channel: dto.channel,
      territoryId: dto.territoryId,
      zipCode: dto.zipCode,
      franchiseId: dto.franchiseId,
    });

    const franchise = await this.prisma.franchise.findUnique({
      where: { id: routing.franchiseId },
      select: { id: true, companyId: true, active: true },
    });
    if (!franchise || !franchise.active) {
      throw new NotFoundException('Resolved franchise not found or inactive.');
    }
    if (user && (user.role === 'FRANCHISE_MANAGER' || user.role === 'FRANCHISE_OPERATOR')) {
      await this.authorizationScopeService.assertFranchiseScope(user, franchise.id);
    }

    const platformCompany = await this.prisma.company.findFirst({
      where: {
        type: CompanyType.FRANQUEADORA,
        isActive: true,
      },
      select: { id: true },
    });
    if (!platformCompany) {
      throw new NotFoundException('No active platform company found for participation distribution.');
    }

    let subtotalAmount = new Prisma.Decimal(0);
    const items = await Promise.all(
      dto.items.map(async (item) => {
        const unitPrice = await this.pricingService.resolveUnitPrice({
          productId: item.productId,
          channel: dto.channel,
          territoryId: routing.territoryId,
          franchiseId: routing.franchiseId,
        });

        const quantity = new Prisma.Decimal(item.quantity.toFixed(3));
        const totalAmount = unitPrice.mul(quantity).toDecimalPlaces(2);
        subtotalAmount = subtotalAmount.add(totalAmount);

        return {
          productId: item.productId,
          quantity,
          unitPrice,
          totalAmount,
        };
      }),
    );

    const discountAmount = this.toMoney(dto.discountAmount ?? 0);
    const freightAmount = this.toMoney(dto.freightAmount ?? 0);
    const totalAmount = subtotalAmount.sub(discountAmount).add(freightAmount).toDecimalPlaces(2);

    if (totalAmount.isNegative()) {
      throw new BadRequestException('Total amount cannot be negative.');
    }

    const participations = this.orderEconomicsService.calculate({
      subtotalAmount,
      channel: dto.channel,
      franchiseId: franchise.id,
      franchiseCompanyId: franchise.companyId,
      platformCompanyId: platformCompany.id,
    });

    const order = await this.ordersRepository.create({
      orderNumber: this.generateOrderNumber(),
      channel: dto.channel,
      status: OrderStatus.ROUTED,
      customerZipCode: dto.zipCode ? this.normalizeZipCode(dto.zipCode) : undefined,
      subtotalAmount,
      discountAmount,
      freightAmount,
      totalAmount,
      currency: CurrencyCode.BRL,
      customerCompany: dto.customerCompanyId
        ? {
            connect: { id: dto.customerCompanyId },
          }
        : undefined,
      territory: {
        connect: { id: routing.territoryId },
      },
      franchise: {
        connect: { id: routing.franchiseId },
      },
      items: {
        create: items.map((item) => ({
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalAmount: item.totalAmount,
          product: {
            connect: { id: item.productId },
          },
        })),
      },
      participations: {
        create: participations.map((entry) => ({
          role: entry.role,
          percentage: entry.percentage,
          amount: entry.amount,
          company: entry.companyId ? { connect: { id: entry.companyId } } : undefined,
          franchise: entry.franchiseId ? { connect: { id: entry.franchiseId } } : undefined,
        })),
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'ORDER',
        entityId: order.id,
        action: 'ORDER_CREATED',
        actorUserId: dto.actorUserId,
        payload: {
          orderNumber: order.orderNumber,
          channel: order.channel,
          territoryId: order.territoryId,
          franchiseId: order.franchiseId,
          subtotalAmount: order.subtotalAmount.toString(),
          totalAmount: order.totalAmount.toString(),
          routingResolvedBy: routing.resolvedBy,
        },
      },
    });

    await this.prisma.operationalEvent.create({
      data: {
        organization: { connect: { id: franchise.companyId } },
        aggregateType: 'ORDER',
        aggregateId: order.id,
        eventType: 'ORDER_CREATED',
        previousState: null,
        nextState: order.status,
        triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
        riskLevel: OperationalRiskLevel.MEDIUM,
        evidenceRequired: false,
        status: OperationalEventStatus.READY,
        payload: {
          orderNumber: order.orderNumber,
          channel: order.channel,
          totalAmount: order.totalAmount.toString(),
          franchiseId: order.franchiseId,
          territoryId: order.territoryId,
        },
      },
    });

    return order;
  }

  async findMany(user?: AuthenticatedUser) {
    const orders = await this.ordersRepository.findMany();
    return user ? this.authorizationScopeService.filterOrders(user, orders) : orders;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const order = await this.ordersRepository.findById(id);
    if (!order) {
      throw new NotFoundException('Order not found.');
    }
    const allowed = user ? this.authorizationScopeService.filterOrders(user, [order]) : [order];
    if (allowed.length === 0) {
      throw new NotFoundException('Order not found.');
    }
    return order;
  }

  private async assertCustomerCompany(customerCompanyId?: string): Promise<void> {
    if (!customerCompanyId) {
      return;
    }

    const company = await this.prisma.company.findUnique({
      where: { id: customerCompanyId },
      select: { id: true, isActive: true },
    });
    if (!company || !company.isActive) {
      throw new NotFoundException('Customer company not found or inactive.');
    }
  }

  private toMoney(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(2));
  }

  private normalizeZipCode(zipCode: string): string {
    const normalized = zipCode.replace(/\D/g, '');
    if (normalized.length !== 8) {
      throw new BadRequestException('zipCode must have 8 digits.');
    }
    return normalized;
  }

  private generateOrderNumber(): string {
    const timestamp = Date.now();
    const suffix = Math.floor(Math.random() * 1000)
      .toString()
      .padStart(3, '0');
    return `ORD-${timestamp}-${suffix}`;
  }
}
