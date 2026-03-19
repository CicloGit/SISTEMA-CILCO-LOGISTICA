import { ProducerProfileStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class UpdateProducerProfileDto {
  @IsOptional()
  @IsUUID()
  preferredTerritoryId?: string | null;

  @IsOptional()
  @IsUUID()
  primaryFranchiseId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(2)
  externalCode?: string | null;

  @IsOptional()
  @IsEnum(ProducerProfileStatus)
  status?: ProducerProfileStatus;

  @IsOptional()
  @IsString()
  @MinLength(3)
  notes?: string | null;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
