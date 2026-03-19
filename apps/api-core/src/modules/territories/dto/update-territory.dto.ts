import { IsBoolean, IsOptional, IsString, Length, MinLength } from 'class-validator';

export class UpdateTerritoryDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(2, 2)
  state?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  city?: string;

  @IsOptional()
  @IsString()
  @Length(8, 8)
  zipCodeStart?: string;

  @IsOptional()
  @IsString()
  @Length(8, 8)
  zipCodeEnd?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
