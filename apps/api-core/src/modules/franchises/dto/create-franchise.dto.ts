import { IsBoolean, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateFranchiseDto {
  @IsString()
  @MinLength(3)
  code!: string;

  @IsString()
  @MinLength(3)
  name!: string;

  @IsUUID()
  companyId!: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
