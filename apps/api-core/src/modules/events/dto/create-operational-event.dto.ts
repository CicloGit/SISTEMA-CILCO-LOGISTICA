import { OperationalRiskLevel } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';

export class CreateOperationalEventDto {
  @IsString()
  organizationId!: string;

  @IsString()
  aggregateType!: string;

  @IsString()
  aggregateId!: string;

  @IsString()
  eventType!: string;

  @IsOptional()
  @IsString()
  previousState?: string;

  @IsOptional()
  @IsString()
  nextState?: string;

  @IsOptional()
  @IsString()
  triggeredByUserId?: string;

  @IsEnum(OperationalRiskLevel)
  riskLevel!: OperationalRiskLevel;

  @IsOptional()
  @IsBoolean()
  evidenceRequired?: boolean;

  @IsOptional()
  payload?: Record<string, unknown>;
}
