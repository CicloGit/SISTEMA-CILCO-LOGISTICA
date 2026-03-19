import { EvidenceType } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateEventEvidenceDto {
  @IsString()
  organizationId!: string;

  @IsString()
  eventId!: string;

  @IsEnum(EvidenceType)
  evidenceType!: EvidenceType;

  @IsOptional()
  @IsString()
  fileUrl?: string;

  @IsOptional()
  @IsNumber()
  gpsLat?: number;

  @IsOptional()
  @IsNumber()
  gpsLng?: number;

  @IsOptional()
  @IsString()
  deviceId?: string;

  @IsOptional()
  metadata?: Record<string, unknown>;

  @IsDateString()
  capturedAt!: string;
}
