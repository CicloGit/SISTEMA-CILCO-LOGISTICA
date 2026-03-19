import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { EVIDENCE_ACCESS_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateEventEvidenceDto } from './dto/create-event-evidence.dto';
import { EvidencesService } from './evidences.service';

@Roles(...EVIDENCE_ACCESS_ROLES)
@Controller('evidences')
export class EvidencesController {
  constructor(private readonly evidencesService: EvidencesService) {}

  @Post()
  create(@Body() dto: CreateEventEvidenceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.evidencesService.create(dto, user);
  }

  @Get()
  findMany(@Query('eventId') eventId: string | undefined, @CurrentUser() user: AuthenticatedUser) {
    return this.evidencesService.findMany(eventId, user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.evidencesService.findById(id, user);
  }
}
