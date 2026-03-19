import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class CompleteTripDto {
  @IsOptional()
  @IsDateString()
  finishedAt?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
