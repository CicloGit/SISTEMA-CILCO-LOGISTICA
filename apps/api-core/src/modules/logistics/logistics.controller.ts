import { Controller, Get, Query } from '@nestjs/common';
import { LOGISTICS_PORTAL_ROLES } from '../auth/authorization.constants';
import { Roles } from '../auth/decorators/roles.decorator';
import { LogisticsDashboardQueryDto } from './dto/logistics-dashboard-query.dto';
import { LogisticsService } from './logistics.service';

@Roles(...LOGISTICS_PORTAL_ROLES)
@Controller('logistics')
export class LogisticsController {
  constructor(private readonly logisticsService: LogisticsService) {}

  @Get('dashboard')
  dashboard(@Query() query: LogisticsDashboardQueryDto) {
    return this.logisticsService.getDashboard(query);
  }
}
