import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { FRANCHISE_PORTAL_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreatePickingDto } from './dto/create-picking.dto';
import { ReleasePickingDto } from './dto/release-picking.dto';
import { PickingsService } from './pickings.service';

@Roles(...FRANCHISE_PORTAL_ROLES)
@Controller('pickings')
export class PickingsController {
  constructor(private readonly pickingsService: PickingsService) {}

  @Post()
  create(@Body() dto: CreatePickingDto, @CurrentUser() user: AuthenticatedUser) {
    return this.pickingsService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.pickingsService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.pickingsService.findById(id, user);
  }

  @Post(':id/release')
  release(@Param('id') id: string, @Body() dto: ReleasePickingDto, @CurrentUser() user: AuthenticatedUser) {
    return this.pickingsService.release(id, dto, user);
  }
}
