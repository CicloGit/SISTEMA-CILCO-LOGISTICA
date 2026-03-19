import { ApprovalStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class DecideApprovalDto {
  @IsEnum(ApprovalStatus)
  status!: ApprovalStatus;

  @IsOptional()
  @IsString()
  @MinLength(3)
  comments?: string;

  @IsOptional()
  @IsUUID()
  decidedByUserId?: string;
}
