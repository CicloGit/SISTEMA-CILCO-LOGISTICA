import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ADMIN_ONLY_ROLES } from '../auth/authorization.constants';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateFranchiseDto } from './dto/create-franchise.dto';
import { UpdateFranchiseDto } from './dto/update-franchise.dto';
import { FranchisesService } from './franchises.service';

@Roles(...ADMIN_ONLY_ROLES)
@Controller('franchises')
export class FranchisesController {
  constructor(private readonly franchisesService: FranchisesService) {}

  @Post()
  create(@Body() dto: CreateFranchiseDto) {
    return this.franchisesService.create(dto);
  }

  @Get()
  findMany() {
    return this.franchisesService.findMany();
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.franchisesService.findById(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateFranchiseDto) {
    return this.franchisesService.update(id, dto);
  }
}
