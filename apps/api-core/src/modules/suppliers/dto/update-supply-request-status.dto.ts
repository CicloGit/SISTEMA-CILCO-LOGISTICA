import { SupplyRequestStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class UpdateSupplyRequestStatusDto {
  @IsEnum(SupplyRequestStatus)
  status!: SupplyRequestStatus;

  @IsOptional()
  @IsString()
  @MinLength(3)
  notes?: string;

  @IsOptional()
  @IsDateString()
  respondedAt?: string;

  @IsOptional()
  @IsDateString()
  fulfilledAt?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
