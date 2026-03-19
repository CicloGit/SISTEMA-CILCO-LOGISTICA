import { SupplyOriginType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateSupplyRequestDto {
  @IsUUID()
  orderId!: string;

  @IsUUID()
  territoryId!: string;

  @IsUUID()
  targetFranchiseId!: string;

  @IsEnum(SupplyOriginType)
  originType!: SupplyOriginType;

  @IsOptional()
  @IsUUID()
  supplierCompanyId?: string;

  @IsOptional()
  @IsUUID()
  producerCompanyId?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  notes?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
