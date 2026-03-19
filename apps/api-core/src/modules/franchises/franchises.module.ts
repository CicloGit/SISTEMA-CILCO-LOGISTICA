import { Module } from '@nestjs/common';
import { FranchisesController } from './franchises.controller';
import { FranchisesRepository } from './franchises.repository';
import { FranchisesService } from './franchises.service';

@Module({
  controllers: [FranchisesController],
  providers: [FranchisesService, FranchisesRepository],
  exports: [FranchisesService, FranchisesRepository],
})
export class FranchisesModule {}
