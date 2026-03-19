import { OperationalEventStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class TransitionOperationalEventDto {
  @IsOptional()
  @IsString()
  previousState?: string;

  @IsOptional()
  @IsString()
  nextState?: string;

  @IsOptional()
  @IsEnum(OperationalEventStatus)
  status?: OperationalEventStatus;

  @IsOptional()
  payload?: Record<string, unknown>;
}
