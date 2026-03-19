import { IsOptional, IsUUID } from 'class-validator';

export class InventoryMovementsQueryDto {
  @IsOptional()
  @IsUUID()
  franchiseId?: string;

  @IsOptional()
  @IsUUID()
  productId?: string;
}
