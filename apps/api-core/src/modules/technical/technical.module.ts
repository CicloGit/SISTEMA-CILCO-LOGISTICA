import { Module } from '@nestjs/common';
import { TerritoriesModule } from '../territories/territories.module';
import { TechnicalController } from './technical.controller';
import { TechnicalRepository } from './technical.repository';
import { TechnicalService } from './technical.service';

@Module({
  imports: [TerritoriesModule],
  controllers: [TechnicalController],
  providers: [TechnicalService, TechnicalRepository],
  exports: [TechnicalService],
})
export class TechnicalModule {}
