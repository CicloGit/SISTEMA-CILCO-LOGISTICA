import { ContractStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class UpdateContractStatusDto {
  @IsEnum(ContractStatus)
  status!: ContractStatus;

  @IsOptional()
  @IsString()
  @MinLength(3)
  notes?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
