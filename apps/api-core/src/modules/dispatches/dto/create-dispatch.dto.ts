import { Type } from 'class-transformer';
import { IsDateString, IsNumber, IsOptional, IsString, IsUUID, Min, MinLength } from 'class-validator';

export class CreateDispatchDto {
  @IsUUID()
  orderId!: string;

  @IsString()
  @MinLength(2)
  routeCode!: string;

  @IsString()
  @MinLength(3)
  responsibleName!: string;

  @IsDateString()
  plannedAt!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  grossWeightKg!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  netWeightKg!: number;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
