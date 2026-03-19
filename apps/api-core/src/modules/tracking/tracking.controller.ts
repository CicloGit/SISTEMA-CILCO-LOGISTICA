import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { LOGISTICS_PORTAL_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateTrackingEventDto } from './dto/create-tracking-event.dto';
import { TrackingService } from './tracking.service';

@Roles(...LOGISTICS_PORTAL_ROLES)
@Controller('tracking')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Post('events')
  createEvent(@Body() dto: CreateTrackingEventDto, @CurrentUser() user: AuthenticatedUser) {
    return this.trackingService.createEvent(dto, user);
  }

  @Get('trips/:tripId')
  findByTripId(@Param('tripId') tripId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.trackingService.findByTripId(tripId, user);
  }
}
