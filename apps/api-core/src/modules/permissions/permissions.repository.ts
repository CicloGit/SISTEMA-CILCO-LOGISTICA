import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class PermissionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.PermissionCreateInput) {
    return this.prisma.permission.create({ data });
  }

  findMany() {
    return this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });
  }

  findById(id: string) {
    return this.prisma.permission.findUnique({
      where: { id },
    });
  }

  findByCode(code: string) {
    return this.prisma.permission.findUnique({
      where: { code },
    });
  }

  update(id: string, data: Prisma.PermissionUpdateInput) {
    return this.prisma.permission.update({
      where: { id },
      data,
    });
  }
}
