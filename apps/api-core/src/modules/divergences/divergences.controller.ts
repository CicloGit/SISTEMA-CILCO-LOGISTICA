import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { DIVERGENCE_ACCESS_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateDivergenceDto } from './dto/create-divergence.dto';
import { ResolveDivergenceDto } from './dto/resolve-divergence.dto';
import { DivergencesService } from './divergences.service';

@Roles(...DIVERGENCE_ACCESS_ROLES)
@Controller('divergences')
export class DivergencesController {
  constructor(private readonly divergencesService: DivergencesService) {}

  @Post()
  create(@Body() dto: CreateDivergenceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.divergencesService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.divergencesService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.divergencesService.findById(id, user);
  }

  @Patch(':id/status')
  resolve(@Param('id') id: string, @Body() dto: ResolveDivergenceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.divergencesService.resolve(id, dto, user);
  }
}
