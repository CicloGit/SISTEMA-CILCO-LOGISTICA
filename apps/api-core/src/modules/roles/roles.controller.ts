import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ADMIN_ONLY_ROLES } from '../auth/authorization.constants';
import { Roles } from '../auth/decorators/roles.decorator';
import { AssignPermissionDto } from './dto/assign-permission.dto';
import { AssignUserRoleDto } from './dto/assign-user-role.dto';
import { CreateOrganizationRoleDto } from './dto/create-organization-role.dto';
import { UpdateOrganizationRoleDto } from './dto/update-organization-role.dto';
import { RolesService } from './roles.service';

@Roles(...ADMIN_ONLY_ROLES)
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  create(@Body() dto: CreateOrganizationRoleDto) {
    return this.rolesService.create(dto);
  }

  @Get()
  findMany() {
    return this.rolesService.findMany();
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.rolesService.findById(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateOrganizationRoleDto) {
    return this.rolesService.update(id, dto);
  }

  @Post(':id/permissions')
  assignPermission(@Param('id') id: string, @Body() dto: AssignPermissionDto) {
    return this.rolesService.assignPermission(id, dto);
  }

  @Post(':id/users')
  assignUser(@Param('id') id: string, @Body() dto: AssignUserRoleDto) {
    return this.rolesService.assignUser(id, dto);
  }

  @Get('users/:userId')
  findByUserId(@Param('userId') userId: string) {
    return this.rolesService.findByUserId(userId);
  }
}
