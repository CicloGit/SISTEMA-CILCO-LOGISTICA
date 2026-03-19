import { ApprovalEntityType } from '@prisma/client';
import { IsEnum, IsObject, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateApprovalDto {
  @IsEnum(ApprovalEntityType)
  entityType!: ApprovalEntityType;

  @IsUUID()
  entityId!: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  comments?: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;

  @IsOptional()
  @IsUUID()
  requestedByUserId?: string;
}
