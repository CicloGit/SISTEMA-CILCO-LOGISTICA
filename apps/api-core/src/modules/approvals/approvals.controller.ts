import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { APPROVAL_ACCESS_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateApprovalDto } from './dto/create-approval.dto';
import { DecideApprovalDto } from './dto/decide-approval.dto';
import { ApprovalsService } from './approvals.service';

@Roles(...APPROVAL_ACCESS_ROLES)
@Controller('approvals')
export class ApprovalsController {
  constructor(private readonly approvalsService: ApprovalsService) {}

  @Post()
  create(@Body() dto: CreateApprovalDto, @CurrentUser() user: AuthenticatedUser) {
    return this.approvalsService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.approvalsService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.approvalsService.findById(id, user);
  }

  @Patch(':id/decision')
  decide(@Param('id') id: string, @Body() dto: DecideApprovalDto, @CurrentUser() user: AuthenticatedUser) {
    return this.approvalsService.decide(id, dto, user);
  }
}
