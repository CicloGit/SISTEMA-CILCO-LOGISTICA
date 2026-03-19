import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ADMIN_ONLY_ROLES } from '../auth/authorization.constants';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { PermissionsService } from './permissions.service';

@Roles(...ADMIN_ONLY_ROLES)
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Post()
  create(@Body() dto: CreatePermissionDto) {
    return this.permissionsService.create(dto);
  }

  @Get()
  findMany() {
    return this.permissionsService.findMany();
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.permissionsService.findById(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePermissionDto) {
    return this.permissionsService.update(id, dto);
  }
}
