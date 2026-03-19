import { IsDateString, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateWithdrawalDto {
  @IsUUID()
  orderId!: string;

  @IsString()
  @MinLength(3)
  responsibleName!: string;

  @IsDateString()
  scheduledAt!: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  pickupCode?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
