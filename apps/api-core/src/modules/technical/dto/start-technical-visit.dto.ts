import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class StartTechnicalVisitDto {
  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
