import { IsOptional, IsUUID } from 'class-validator';

export class CreatePickingDto {
  @IsUUID()
  orderId!: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
