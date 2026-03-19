import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class StartTripDto {
  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
