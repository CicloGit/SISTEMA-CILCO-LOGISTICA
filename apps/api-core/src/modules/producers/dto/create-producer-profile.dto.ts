import { ProducerProfileStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateProducerProfileDto {
  @IsUUID()
  companyId!: string;

  @IsOptional()
  @IsUUID()
  preferredTerritoryId?: string;

  @IsOptional()
  @IsUUID()
  primaryFranchiseId?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  externalCode?: string;

  @IsOptional()
  @IsEnum(ProducerProfileStatus)
  status?: ProducerProfileStatus;

  @IsOptional()
  @IsString()
  @MinLength(3)
  notes?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
