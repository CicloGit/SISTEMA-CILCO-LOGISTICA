import { Controller, Get, Param, Query } from '@nestjs/common';
import { FRANCHISE_PORTAL_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { InventoryMovementsQueryDto } from './dto/inventory-movements-query.dto';
import { InventoryService } from './inventory.service';

@Roles(...FRANCHISE_PORTAL_ROLES)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('balances/:franchiseId')
  findBalancesByFranchise(@Param('franchiseId') franchiseId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.inventoryService.findBalancesByFranchise(franchiseId, user);
  }

  @Get('movements')
  findMovements(@Query() query: InventoryMovementsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.inventoryService.findMovements(query, user);
  }
}
