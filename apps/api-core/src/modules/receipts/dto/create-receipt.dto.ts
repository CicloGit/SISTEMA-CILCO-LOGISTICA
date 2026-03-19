import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CreateReceiptItemDto } from './create-receipt-item.dto';

export class CreateReceiptDto {
  @IsUUID()
  franchiseId!: string;

  @IsString()
  @MinLength(3)
  documentNumber!: string;

  @IsOptional()
  @IsUUID()
  issuerCompanyId?: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateReceiptItemDto)
  items!: CreateReceiptItemDto[];

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
