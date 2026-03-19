import { IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class RejectReceiptDto {
  @IsString()
  @MinLength(3)
  reason!: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
