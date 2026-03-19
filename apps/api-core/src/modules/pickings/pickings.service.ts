import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  InventoryMovementType,
  OperationalEventStatus,
  OperationalRiskLevel,
  OrderStatus,
  PickingStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { InventoryService } from '../inventory/inventory.service';
import { CreatePickingDto } from './dto/create-picking.dto';
import { ReleasePickingDto } from './dto/release-picking.dto';
import { PickingsRepository } from './pickings.repository';

@Injectable()
export class PickingsService {
  constructor(
    private readonly pickingsRepository: PickingsRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly inventoryService: InventoryService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const pickings = await this.pickingsRepository.findMany();
    return user ? this.authorizationScopeService.filterFranchiseOwned(user, pickings) : pickings;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const picking = await this.pickingsRepository.findById(id);
    if (!picking) {
      throw new NotFoundException('Picking not found.');
    }
    if (user && this.authorizationScopeService.filterFranchiseOwned(user, [picking]).length === 0) {
      throw new NotFoundException('Picking not found.');
    }
    return picking;
  }

  async create(dto: CreatePickingDto, user?: AuthenticatedUser) {
    const existing = await this.pickingsRepository.findByOrderId(dto.orderId);
    if (existing && existing.status !== PickingStatus.CANCELLED) {
      throw new ConflictException('Picking already exists for this order.');
    }

    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { items: true },
    });
    if (!order) {
      throw new NotFoundException('Order not found.');
    }
    if (user) {
      await this.authorizationScopeService.assertFranchiseScope(user, order.franchiseId);
    }
    if (order.status !== OrderStatus.ROUTED && order.status !== OrderStatus.CONFIRMED) {
      throw new BadRequestException('Only routed/confirmed orders can be picked.');
    }
    if (order.items.length === 0) {
      throw new BadRequestException('Order has no items to pick.');
    }

    return this.prisma.$transaction(async (tx) => {
      const picking = await tx.picking.create({
        data: {
          orderId: order.id,
          franchiseId: order.franchiseId,
          status: PickingStatus.CREATED,
          items: {
            create: order.items.map((item) => ({
              orderItemId: item.id,
              productId: item.productId,
              quantity: item.quantity,
            })),
          },
        },
        include: {
          order: true,
          franchise: true,
          items: true,
        },
      });

      for (const item of picking.items) {
        await this.inventoryService.applyMovementInTransaction(tx, {
          franchiseId: picking.franchiseId,
          productId: item.productId,
          quantity: item.quantity,
          movementType: InventoryMovementType.PICKING_RESERVE,
          referenceType: 'PICKING',
          referenceId: picking.id,
          actorUserId: dto.actorUserId,
        });
      }

      const updated = await tx.picking.update({
        where: { id: picking.id },
        data: { status: PickingStatus.RESERVED },
        include: {
          order: true,
          franchise: true,
          items: { include: { product: true } },
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'PICKING',
          entityId: updated.id,
          action: 'PICKING_RESERVED',
          actorUserId: dto.actorUserId,
          payload: {
            orderId: updated.orderId,
            franchiseId: updated.franchiseId,
            itemsCount: updated.items.length,
          },
        },
      });

      await tx.operationalEvent.create({
        data: {
          organization: { connect: { id: updated.franchise.companyId } },
          aggregateType: 'PICKING',
          aggregateId: updated.id,
          eventType: 'PICKING_RESERVED',
          previousState: picking.status,
          nextState: updated.status,
          triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
          riskLevel: OperationalRiskLevel.MEDIUM,
          evidenceRequired: false,
          status: OperationalEventStatus.READY,
          payload: {
            orderId: updated.orderId,
            itemsCount: updated.items.length,
          },
        },
      });

      return updated;
    });
  }

  async release(id: string, dto: ReleasePickingDto, user?: AuthenticatedUser) {
    const picking = await this.findById(id, user);
    if (picking.status !== PickingStatus.RESERVED) {
      throw new BadRequestException('Only reserved pickings can be released.');
    }

    return this.prisma.$transaction(async (tx) => {
      for (const item of picking.items) {
        await this.inventoryService.applyMovementInTransaction(tx, {
          franchiseId: picking.franchiseId,
          productId: item.productId,
          quantity: item.quantity,
          movementType: InventoryMovementType.PICKING_RELEASE,
          referenceType: 'PICKING',
          referenceId: picking.id,
          actorUserId: dto.actorUserId,
        });
      }

      const updated = await tx.picking.update({
        where: { id: picking.id },
        data: { status: PickingStatus.RELEASED },
        include: {
          order: true,
          franchise: true,
          items: { include: { product: true } },
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'PICKING',
          entityId: updated.id,
          action: 'PICKING_RELEASED',
          actorUserId: dto.actorUserId,
          payload: {
            orderId: updated.orderId,
            franchiseId: updated.franchiseId,
          },
        },
      });

      await tx.operationalEvent.create({
        data: {
          organization: { connect: { id: updated.franchise.companyId } },
          aggregateType: 'PICKING',
          aggregateId: updated.id,
          eventType: 'PICKING_RELEASED',
          previousState: picking.status,
          nextState: updated.status,
          triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
          riskLevel: OperationalRiskLevel.MEDIUM,
          evidenceRequired: false,
          status: OperationalEventStatus.READY,
          payload: {
            orderId: updated.orderId,
          },
        },
      });

      return updated;
    });
  }
}
