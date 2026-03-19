import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class ReleaseSettlementDto {
  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsString()
  actorUserId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
