import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { SETTLEMENT_ACCESS_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { ReleaseSettlementDto } from './dto/release-settlement.dto';
import { SettlementsService } from './settlements.service';

@Roles(...SETTLEMENT_ACCESS_ROLES)
@Controller('settlements')
export class SettlementsController {
  constructor(private readonly settlementsService: SettlementsService) {}

  @Post()
  create(@Body() dto: CreateSettlementDto, @CurrentUser() user: AuthenticatedUser) {
    return this.settlementsService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.settlementsService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.settlementsService.findById(id, user);
  }

  @Post(':id/release')
  release(@Param('id') id: string, @Body() dto: ReleaseSettlementDto, @CurrentUser() user: AuthenticatedUser) {
    return this.settlementsService.release(id, dto, user);
  }
}
