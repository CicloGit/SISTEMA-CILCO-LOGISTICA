import { IsOptional, IsUUID } from 'class-validator';

export class LogisticsDashboardQueryDto {
  @IsOptional()
  @IsUUID()
  logisticsCompanyId?: string;
}
