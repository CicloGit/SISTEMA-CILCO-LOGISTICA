import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  PRODUCER_PORTAL_ROLES,
  TECHNICAL_PORTAL_ROLES,
} from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CompleteTechnicalVisitDto } from './dto/complete-technical-visit.dto';
import { CreateTechnicalVisitDto } from './dto/create-technical-visit.dto';
import { StartTechnicalVisitDto } from './dto/start-technical-visit.dto';
import { TechnicalService } from './technical.service';

@Roles(...new Set([...TECHNICAL_PORTAL_ROLES, ...PRODUCER_PORTAL_ROLES]))
@Controller('technical')
export class TechnicalController {
  constructor(private readonly technicalService: TechnicalService) {}

  @Post('visits')
  createVisit(@Body() dto: CreateTechnicalVisitDto, @CurrentUser() user: AuthenticatedUser) {
    return this.technicalService.createVisit(dto, user);
  }

  @Get('visits')
  findVisits(@CurrentUser() user: AuthenticatedUser) {
    return this.technicalService.findVisits(user);
  }

  @Get('visits/:id')
  findVisitById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.technicalService.findVisitById(id, user);
  }

  @Post('visits/:id/start')
  startVisit(@Param('id') id: string, @Body() dto: StartTechnicalVisitDto, @CurrentUser() user: AuthenticatedUser) {
    return this.technicalService.startVisit(id, dto, user);
  }

  @Post('visits/:id/complete')
  completeVisit(
    @Param('id') id: string,
    @Body() dto: CompleteTechnicalVisitDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.technicalService.completeVisit(id, dto, user);
  }
}
