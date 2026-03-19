import { ContractType, CurrencyCode } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsUUID,
  Min,
  MinLength,
  IsString,
} from 'class-validator';

export class CreateContractDto {
  @IsString()
  @MinLength(4)
  contractNumber!: string;

  @IsEnum(ContractType)
  type!: ContractType;

  @IsUUID()
  franchiseId!: string;

  @IsOptional()
  @IsUUID()
  supplierCompanyId?: string;

  @IsOptional()
  @IsUUID()
  producerCompanyId?: string;

  @IsDateString()
  startDate!: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  valueAmount?: number;

  @IsOptional()
  @IsEnum(CurrencyCode)
  currency?: CurrencyCode;

  @IsOptional()
  @IsObject()
  terms?: Record<string, unknown>;

  @IsOptional()
  @IsUUID()
  createdByUserId?: string;
}
