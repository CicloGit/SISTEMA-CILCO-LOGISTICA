import { IsOptional, IsUUID } from 'class-validator';

export class ValidateReceiptDto {
  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
