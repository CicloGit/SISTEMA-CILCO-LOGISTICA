import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class ConfirmWithdrawalDto {
  @IsOptional()
  @IsDateString()
  withdrawnAt?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
