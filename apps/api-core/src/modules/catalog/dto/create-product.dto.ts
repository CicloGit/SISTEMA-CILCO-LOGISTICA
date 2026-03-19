import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateProductDto {
  @IsString()
  @MinLength(3)
  name!: string;

  @IsString()
  @MinLength(3)
  sku!: string;

  @IsString()
  @MinLength(1)
  unit!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
