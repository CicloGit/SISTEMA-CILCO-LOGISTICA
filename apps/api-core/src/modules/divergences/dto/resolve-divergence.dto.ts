import { DivergenceStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class ResolveDivergenceDto {
  @IsEnum(DivergenceStatus)
  status!: DivergenceStatus;

  @IsOptional()
  @IsString()
  @MinLength(3)
  resolutionNotes?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
