import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { EVENT_ACCESS_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateOperationalEventDto } from './dto/create-operational-event.dto';
import { TransitionOperationalEventDto } from './dto/transition-operational-event.dto';
import { EventsService } from './events.service';

@Roles(...EVENT_ACCESS_ROLES)
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  create(@Body() dto: CreateOperationalEventDto, @CurrentUser() user: AuthenticatedUser) {
    return this.eventsService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.eventsService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.eventsService.findById(id, user);
  }

  @Patch(':id/transition')
  transition(@Param('id') id: string, @Body() dto: TransitionOperationalEventDto, @CurrentUser() user: AuthenticatedUser) {
    return this.eventsService.transition(id, dto, user);
  }
}
