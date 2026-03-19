import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateSettlementDto {
  @IsString()
  organizationId!: string;

  @IsOptional()
  @IsString()
  eventId?: string;

  @IsOptional()
  @IsString()
  orderId?: string;

  @IsNumber()
  @Min(0)
  grossAmount!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  retainedAmount?: number;
}
