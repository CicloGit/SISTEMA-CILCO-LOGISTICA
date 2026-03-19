import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateOrganizationRoleDto {
  @IsString()
  companyId!: string;

  @IsString()
  @MinLength(2)
  code!: string;

  @IsString()
  @MinLength(3)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isSystem?: boolean;
}
