import { CompanyType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateCompanyDto {
  @IsString()
  @MinLength(3)
  legalName!: string;

  @IsOptional()
  @IsString()
  tradeName?: string;

  @IsString()
  documentNumber!: string;

  @IsEnum(CompanyType)
  type!: CompanyType;
}
