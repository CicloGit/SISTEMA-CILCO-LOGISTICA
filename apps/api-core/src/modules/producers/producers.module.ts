import { Module } from '@nestjs/common';
import { TerritoriesModule } from '../territories/territories.module';
import { ProducersController } from './producers.controller';
import { ProducersRepository } from './producers.repository';
import { ProducersService } from './producers.service';

@Module({
  imports: [TerritoriesModule],
  controllers: [ProducersController],
  providers: [ProducersService, ProducersRepository],
  exports: [ProducersService],
})
export class ProducersModule {}
