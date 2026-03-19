import { IsDateString, IsObject, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CompleteTechnicalVisitDto {
  @IsOptional()
  @IsDateString()
  completedAt?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  summary?: string;

  @IsOptional()
  @IsObject()
  checklist?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, unknown>;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
