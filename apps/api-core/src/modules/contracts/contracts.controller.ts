import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { CONTRACT_ACCESS_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateContractDto } from './dto/create-contract.dto';
import { UpdateContractStatusDto } from './dto/update-contract-status.dto';
import { ContractsService } from './contracts.service';

@Roles(...CONTRACT_ACCESS_ROLES)
@Controller('contracts')
export class ContractsController {
  constructor(private readonly contractsService: ContractsService) {}

  @Post()
  create(@Body() dto: CreateContractDto, @CurrentUser() user: AuthenticatedUser) {
    return this.contractsService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.contractsService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.contractsService.findById(id, user);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateContractStatusDto, @CurrentUser() user: AuthenticatedUser) {
    return this.contractsService.updateStatus(id, dto, user);
  }
}
