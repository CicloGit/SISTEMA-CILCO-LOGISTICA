import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import {
  ADMIN_ONLY_ROLES,
  ORDER_ACCESS_ROLES,
} from '../auth/authorization.constants';
import { Roles } from '../auth/decorators/roles.decorator';
import { AssignFranchiseDto } from './dto/assign-franchise.dto';
import { CreateTerritoryDto } from './dto/create-territory.dto';
import { UpdateTerritoryDto } from './dto/update-territory.dto';
import { ValidateOrderContextDto } from './dto/validate-order-context.dto';
import { TerritoriesService } from './territories.service';

@Roles(...ADMIN_ONLY_ROLES)
@Controller('territories')
export class TerritoriesController {
  constructor(private readonly territoriesService: TerritoriesService) {}

  @Post()
  create(@Body() dto: CreateTerritoryDto) {
    return this.territoriesService.create(dto);
  }

  @Get()
  findMany() {
    return this.territoriesService.findMany();
  }

  @Post('assignments')
  assignFranchise(@Body() dto: AssignFranchiseDto) {
    return this.territoriesService.assignFranchise(dto);
  }

  @Post('validate-order-context')
  @Roles(...ORDER_ACCESS_ROLES)
  validateOrderContext(@Body() dto: ValidateOrderContextDto) {
    return this.territoriesService.validateOrderContext(dto);
  }

  @Get('resolve-franchise/:territoryId')
  @Roles(...ORDER_ACCESS_ROLES)
  resolveResponsibleFranchise(@Param('territoryId') territoryId: string) {
    return this.territoriesService.resolveResponsibleFranchise(territoryId);
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.territoriesService.findById(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTerritoryDto) {
    return this.territoriesService.update(id, dto);
  }
}
