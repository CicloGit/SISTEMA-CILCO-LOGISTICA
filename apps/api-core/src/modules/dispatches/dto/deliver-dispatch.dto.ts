import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class DeliverDispatchDto {
  @IsOptional()
  @IsDateString()
  deliveredAt?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
