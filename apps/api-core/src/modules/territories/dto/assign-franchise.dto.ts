import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsUUID, Min } from 'class-validator';

export class AssignFranchiseDto {
  @IsUUID()
  territoryId!: string;

  @IsUUID()
  franchiseId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  priority!: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
