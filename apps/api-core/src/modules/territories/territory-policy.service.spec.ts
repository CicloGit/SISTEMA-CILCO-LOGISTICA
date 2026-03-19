import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SalesChannel } from '@prisma/client';
import { TerritoriesRepository } from './territories.repository';
import { TerritoryPolicyService } from './territory-policy.service';

describe('TerritoryPolicyService (R1-R3)', () => {
  let service: TerritoryPolicyService;

  const territoriesRepository: Pick<
    TerritoriesRepository,
    'findById' | 'findAssignmentByTerritoryAndFranchise' | 'findPrimaryActiveAssignment'
  > = {
    findById: jest.fn(),
    findAssignmentByTerritoryAndFranchise: jest.fn(),
    findPrimaryActiveAssignment: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new TerritoryPolicyService(territoriesRepository as TerritoriesRepository);
  });

  it('should resolve franchise for ONLINE order by territory (R1)', async () => {
    (territoriesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'territory-1',
      active: true,
    });
    (territoriesRepository.findPrimaryActiveAssignment as jest.Mock).mockResolvedValue({
      territoryId: 'territory-1',
      franchiseId: 'franchise-1',
    });

    const result = await service.validateOrderContext({
      channel: SalesChannel.ONLINE,
      territoryId: 'territory-1',
    });

    expect(result).toEqual({
      territoryId: 'territory-1',
      franchiseId: 'franchise-1',
      resolvedBy: 'territory-priority',
    });
  });

  it('should reject order when provided franchise is not assigned to territory (R3)', async () => {
    (territoriesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'territory-1',
      active: true,
    });
    (territoriesRepository.findAssignmentByTerritoryAndFranchise as jest.Mock).mockResolvedValue(null);

    await expect(
      service.validateOrderContext({
        channel: SalesChannel.ONLINE,
        territoryId: 'territory-1',
        franchiseId: 'franchise-999',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('should resolve primary franchise by territory when franchise is not provided (R2)', async () => {
    (territoriesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'territory-1',
      active: true,
    });
    (territoriesRepository.findPrimaryActiveAssignment as jest.Mock).mockResolvedValue({
      territoryId: 'territory-1',
      franchiseId: 'franchise-1',
    });

    const result = await service.validateOrderContext({
      channel: SalesChannel.OFFLINE,
      territoryId: 'territory-1',
    });

    expect(result).toEqual({
      territoryId: 'territory-1',
      franchiseId: 'franchise-1',
      resolvedBy: 'territory-priority',
    });
  });

  it('should fail when territory has no active franchise assignment (R2)', async () => {
    (territoriesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'territory-1',
      active: true,
    });
    (territoriesRepository.findPrimaryActiveAssignment as jest.Mock).mockResolvedValue(null);

    await expect(
      service.validateOrderContext({
        channel: SalesChannel.OFFLINE,
        territoryId: 'territory-1',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
