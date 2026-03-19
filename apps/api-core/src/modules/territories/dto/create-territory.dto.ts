import { IsBoolean, IsOptional, IsString, Length, MinLength } from 'class-validator';

export class CreateTerritoryDto {
  @IsString()
  @MinLength(3)
  code!: string;

  @IsString()
  @MinLength(3)
  name!: string;

  @IsString()
  @Length(2, 2)
  state!: string;

  @IsString()
  @MinLength(2)
  city!: string;

  @IsString()
  @Length(8, 8)
  zipCodeStart!: string;

  @IsString()
  @Length(8, 8)
  zipCodeEnd!: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
