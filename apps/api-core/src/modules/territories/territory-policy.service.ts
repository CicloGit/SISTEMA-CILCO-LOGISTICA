import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SalesChannel } from '@prisma/client';
import { ValidateOrderContextDto } from './dto/validate-order-context.dto';
import { TerritoriesRepository } from './territories.repository';

@Injectable()
export class TerritoryPolicyService {
  constructor(private readonly territoriesRepository: TerritoriesRepository) {}

  async resolveResponsibleFranchise(territoryId: string) {
    const assignment = await this.territoriesRepository.findPrimaryActiveAssignment(territoryId);
    if (!assignment) {
      throw new NotFoundException(
        'No active franchise assignment for this territory. Rule R2 requires a responsible franchise.',
      );
    }

    return assignment;
  }

  async validateOrderContext(dto: ValidateOrderContextDto) {
    const territory = await this.territoriesRepository.findById(dto.territoryId);
    if (!territory || !territory.active) {
      throw new NotFoundException('Territory not found or inactive.');
    }

    if (dto.franchiseId) {
      const assignment = await this.territoriesRepository.findAssignmentByTerritoryAndFranchise(
        dto.territoryId,
        dto.franchiseId,
      );

      if (!assignment) {
        throw new BadRequestException(
          'Rule R3 violation: provided franchise is not active for this territory.',
        );
      }

      return {
        territoryId: dto.territoryId,
        franchiseId: assignment.franchiseId,
        resolvedBy: 'explicit-assignment',
      };
    }

    if (dto.channel === SalesChannel.ONLINE && !dto.franchiseId) {
      const resolvedForOnline = await this.resolveResponsibleFranchise(dto.territoryId);
      return {
        territoryId: dto.territoryId,
        franchiseId: resolvedForOnline.franchiseId,
        resolvedBy: 'territory-priority',
      };
    }

    const resolved = await this.resolveResponsibleFranchise(dto.territoryId);
    return {
      territoryId: dto.territoryId,
      franchiseId: resolved.franchiseId,
      resolvedBy: 'territory-priority',
    };
  }
}
