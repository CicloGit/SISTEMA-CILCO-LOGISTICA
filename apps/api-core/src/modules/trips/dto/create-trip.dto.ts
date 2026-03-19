import { IsDateString, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateTripDto {
  @IsUUID()
  dispatchId!: string;

  @IsUUID()
  logisticsCompanyId!: string;

  @IsString()
  @MinLength(5)
  vehiclePlate!: string;

  @IsString()
  @MinLength(3)
  driverName!: string;

  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
