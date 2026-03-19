import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { LOGISTICS_PORTAL_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateTripDto } from './dto/create-trip.dto';
import { CompleteTripDto } from './dto/complete-trip.dto';
import { StartTripDto } from './dto/start-trip.dto';
import { TripsService } from './trips.service';

@Roles(...LOGISTICS_PORTAL_ROLES)
@Controller('trips')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Post()
  create(@Body() dto: CreateTripDto, @CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.findById(id, user);
  }

  @Post(':id/start')
  start(@Param('id') id: string, @Body() dto: StartTripDto, @CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.start(id, dto, user);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string, @Body() dto: CompleteTripDto, @CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.complete(id, dto, user);
  }
}
