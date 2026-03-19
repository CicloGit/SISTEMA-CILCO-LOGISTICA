import { Controller, Get, Query } from '@nestjs/common';
import {
  ADMIN_ONLY_ROLES,
  COMPLIANCE_REPORT_ROLES,
  FINANCIAL_REPORT_ROLES,
  MASTER_REPORT_ROLES,
  OPERATIONS_REPORT_ROLES,
} from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ReportsQueryDto } from './dto/reports-query.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('executive')
  @Roles(...ADMIN_ONLY_ROLES)
  getExecutiveSummary(@Query() query: ReportsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.getExecutiveSummary(query, user);
  }

  @Get('operations')
  @Roles(...OPERATIONS_REPORT_ROLES)
  getOperationsSummary(@Query() query: ReportsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.getOperationsSummary(query, user);
  }

  @Get('compliance')
  @Roles(...COMPLIANCE_REPORT_ROLES)
  getComplianceSummary(@Query() query: ReportsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.getComplianceSummary(query, user);
  }

  @Get('master')
  @Roles(...MASTER_REPORT_ROLES)
  getMasterSummary(@Query() query: ReportsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.getMasterSummary(query, user);
  }

  @Get('financial')
  @Roles(...FINANCIAL_REPORT_ROLES)
  getFinancialSummary(@Query() query: ReportsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.getFinancialSummary(query, user);
  }
}
