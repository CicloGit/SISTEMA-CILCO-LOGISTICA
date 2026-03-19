import { DivergenceSeverity } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateDivergenceDto {
  @IsString()
  @MinLength(2)
  entityType!: string;

  @IsString()
  @MinLength(2)
  entityId!: string;

  @IsEnum(DivergenceSeverity)
  severity!: DivergenceSeverity;

  @IsString()
  @MinLength(5)
  description!: string;

  @IsOptional()
  @IsUUID()
  reporterUserId?: string;

  @IsOptional()
  @IsUUID()
  ownerCompanyId?: string;

  @IsOptional()
  @IsUUID()
  contractId?: string;

  @IsOptional()
  @IsUUID()
  technicalVisitId?: string;
}
