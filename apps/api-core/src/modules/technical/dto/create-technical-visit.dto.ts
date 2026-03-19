import { IsDateString, IsObject, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateTechnicalVisitDto {
  @IsUUID()
  technicalCompanyId!: string;

  @IsUUID()
  producerCompanyId!: string;

  @IsOptional()
  @IsUUID()
  franchiseId?: string;

  @IsOptional()
  @IsUUID()
  territoryId?: string;

  @IsDateString()
  scheduledAt!: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  summary?: string;

  @IsOptional()
  @IsObject()
  checklist?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, unknown>;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
