import { SalesChannel } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';

export class ValidateOrderContextDto {
  @IsEnum(SalesChannel)
  channel!: SalesChannel;

  @IsUUID()
  territoryId!: string;

  @IsOptional()
  @IsUUID()
  franchiseId?: string;
}
