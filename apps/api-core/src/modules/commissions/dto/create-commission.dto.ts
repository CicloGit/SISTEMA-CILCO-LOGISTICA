import { IsNumber, IsString, Max, Min } from 'class-validator';

export class CreateCommissionDto {
  @IsString()
  organizationId!: string;

  @IsString()
  settlementId!: string;

  @IsString()
  beneficiaryCompanyId!: string;

  @IsString()
  commissionType!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  percentage!: number;

  @IsNumber()
  @Min(0)
  amount!: number;
}
