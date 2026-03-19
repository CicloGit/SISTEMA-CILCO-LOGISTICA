import { IsOptional, IsUUID } from 'class-validator';

export class ReleasePickingDto {
  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}
