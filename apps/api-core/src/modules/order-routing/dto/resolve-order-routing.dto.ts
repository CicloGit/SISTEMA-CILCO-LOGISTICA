import { SalesChannel } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class ResolveOrderRoutingDto {
  @IsEnum(SalesChannel)
  channel!: SalesChannel;

  @IsOptional()
  @IsUUID()
  territoryId?: string;

  @IsOptional()
  @IsString()
  @Length(8, 8)
  zipCode?: string;

  @IsOptional()
  @IsUUID()
  franchiseId?: string;
}
