import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { PermissionsRepository } from '../permissions/permissions.repository';
import { AssignPermissionDto } from './dto/assign-permission.dto';
import { AssignUserRoleDto } from './dto/assign-user-role.dto';
import { CreateOrganizationRoleDto } from './dto/create-organization-role.dto';
import { UpdateOrganizationRoleDto } from './dto/update-organization-role.dto';
import { RolesRepository } from './roles.repository';

@Injectable()
export class RolesService {
  constructor(
    private readonly rolesRepository: RolesRepository,
    private readonly permissionsRepository: PermissionsRepository,
    private readonly prisma: PrismaService,
  ) {}

  async create(dto: CreateOrganizationRoleDto) {
    await this.assertActiveCompany(dto.companyId);

    const code = dto.code.trim().toUpperCase();
    const existing = await this.rolesRepository.findByCompanyAndCode(dto.companyId, code);
    if (existing) {
      throw new ConflictException('Role code already exists in this company.');
    }

    return this.rolesRepository.create({
      code,
      name: dto.name.trim(),
      description: dto.description?.trim(),
      isSystem: dto.isSystem ?? false,
      company: { connect: { id: dto.companyId } },
    });
  }

  findMany() {
    return this.rolesRepository.findMany();
  }

  async findById(id: string) {
    const role = await this.rolesRepository.findById(id);
    if (!role) {
      throw new NotFoundException('Organization role not found.');
    }

    return role;
  }

  async update(id: string, dto: UpdateOrganizationRoleDto) {
    const current = await this.findById(id);

    if (dto.code) {
      const normalizedCode = dto.code.trim().toUpperCase();
      const existing = await this.rolesRepository.findByCompanyAndCode(current.companyId, normalizedCode);
      if (existing && existing.id !== id) {
        throw new ConflictException('Role code already exists in this company.');
      }
    }

    return this.rolesRepository.update(id, {
      code: dto.code?.trim().toUpperCase(),
      name: dto.name?.trim(),
      description: dto.description === null ? null : dto.description?.trim(),
      isSystem: dto.isSystem,
    });
  }

  async assignPermission(roleId: string, dto: AssignPermissionDto) {
    const role = await this.findById(roleId);
    const permission = await this.permissionsRepository.findById(dto.permissionId);
    if (!permission) {
      throw new NotFoundException('Permission not found.');
    }

    const existing = await this.rolesRepository.findRolePermission(role.id, permission.id);
    if (existing) {
      throw new ConflictException('Permission already linked to this role.');
    }

    return this.rolesRepository.assignPermission(role.id, permission.id);
  }

  async assignUser(roleId: string, dto: AssignUserRoleDto) {
    const role = await this.findById(roleId);
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true, companyId: true, isActive: true },
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('User not found or inactive.');
    }

    if (user.companyId && user.companyId !== role.companyId) {
      throw new ConflictException('User belongs to a different company.');
    }

    const existing = await this.rolesRepository.findUserAssignment(role.id, user.id);
    if (existing) {
      throw new ConflictException('User already assigned to this role.');
    }

    return this.rolesRepository.assignUser(role.id, user.id);
  }

  async findByUserId(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('User not found.');
    }

    return this.rolesRepository.findAssignmentsByUserId(userId);
  }

  private async assertActiveCompany(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, isActive: true },
    });

    if (!company || !company.isActive) {
      throw new NotFoundException('Company not found or inactive.');
    }
  }
}
