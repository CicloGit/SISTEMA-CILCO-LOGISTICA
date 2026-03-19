import { Module } from '@nestjs/common';
import { TerritoriesController } from './territories.controller';
import { TerritoriesRepository } from './territories.repository';
import { TerritoryPolicyService } from './territory-policy.service';
import { TerritoriesService } from './territories.service';

@Module({
  controllers: [TerritoriesController],
  providers: [TerritoriesService, TerritoriesRepository, TerritoryPolicyService],
  exports: [TerritoriesService, TerritoriesRepository, TerritoryPolicyService],
})
export class TerritoriesModule {}
