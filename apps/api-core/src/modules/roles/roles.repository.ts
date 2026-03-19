import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class RolesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.OrganizationRoleCreateInput) {
    return this.prisma.organizationRole.create({
      data,
      include: this.include(),
    });
  }

  findMany() {
    return this.prisma.organizationRole.findMany({
      include: this.include(),
      orderBy: [{ companyId: 'asc' }, { code: 'asc' }],
    });
  }

  findById(id: string) {
    return this.prisma.organizationRole.findUnique({
      where: { id },
      include: this.include(),
    });
  }

  findByCompanyAndCode(companyId: string, code: string) {
    return this.prisma.organizationRole.findUnique({
      where: {
        companyId_code: {
          companyId,
          code,
        },
      },
      include: this.include(),
    });
  }

  update(id: string, data: Prisma.OrganizationRoleUpdateInput) {
    return this.prisma.organizationRole.update({
      where: { id },
      data,
      include: this.include(),
    });
  }

  assignPermission(organizationRoleId: string, permissionId: string) {
    return this.prisma.rolePermission.create({
      data: {
        organizationRole: { connect: { id: organizationRoleId } },
        permission: { connect: { id: permissionId } },
      },
      include: {
        permission: true,
        organizationRole: true,
      },
    });
  }

  findRolePermission(organizationRoleId: string, permissionId: string) {
    return this.prisma.rolePermission.findFirst({
      where: {
        organizationRoleId,
        permissionId,
      },
    });
  }

  assignUser(organizationRoleId: string, userId: string) {
    return this.prisma.userOrganizationRole.create({
      data: {
        organizationRole: { connect: { id: organizationRoleId } },
        user: { connect: { id: userId } },
      },
      include: {
        user: true,
        organizationRole: {
          include: this.include(),
        },
      },
    });
  }

  findUserAssignment(organizationRoleId: string, userId: string) {
    return this.prisma.userOrganizationRole.findFirst({
      where: {
        organizationRoleId,
        userId,
      },
    });
  }

  findAssignmentsByUserId(userId: string) {
    return this.prisma.userOrganizationRole.findMany({
      where: { userId },
      include: {
        organizationRole: {
          include: this.include(),
        },
      },
      orderBy: {
        assignedAt: 'desc',
      },
    });
  }

  private include() {
    return {
      company: true,
      permissions: {
        include: {
          permission: true,
        },
      },
      userAssignments: {
        include: {
          user: true,
        },
      },
    } satisfies Prisma.OrganizationRoleInclude;
  }
}
