import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  FRANCHISE_PORTAL_ROLES,
  LOGISTICS_PORTAL_ROLES,
} from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateDispatchDto } from './dto/create-dispatch.dto';
import { DeliverDispatchDto } from './dto/deliver-dispatch.dto';
import { DispatchesService } from './dispatches.service';

@Roles(...new Set([...FRANCHISE_PORTAL_ROLES, ...LOGISTICS_PORTAL_ROLES]))
@Controller('dispatches')
export class DispatchesController {
  constructor(private readonly dispatchesService: DispatchesService) {}

  @Post()
  create(@Body() dto: CreateDispatchDto, @CurrentUser() user: AuthenticatedUser) {
    return this.dispatchesService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.dispatchesService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dispatchesService.findById(id, user);
  }

  @Post(':id/deliver')
  deliver(@Param('id') id: string, @Body() dto: DeliverDispatchDto, @CurrentUser() user: AuthenticatedUser) {
    return this.dispatchesService.deliver(id, dto, user);
  }
}
