import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { PermissionsRepository } from './permissions.repository';

@Injectable()
export class PermissionsService {
  constructor(private readonly permissionsRepository: PermissionsRepository) {}

  async create(dto: CreatePermissionDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.permissionsRepository.findByCode(code);
    if (existing) {
      throw new ConflictException('Permission code already exists.');
    }

    return this.permissionsRepository.create({
      code,
      name: dto.name.trim(),
      description: dto.description?.trim(),
      module: dto.module?.trim().toLowerCase(),
    });
  }

  findMany() {
    return this.permissionsRepository.findMany();
  }

  async findById(id: string) {
    const permission = await this.permissionsRepository.findById(id);
    if (!permission) {
      throw new NotFoundException('Permission not found.');
    }

    return permission;
  }

  async update(id: string, dto: UpdatePermissionDto) {
    await this.findById(id);

    if (dto.code) {
      const normalizedCode = dto.code.trim().toUpperCase();
      const existing = await this.permissionsRepository.findByCode(normalizedCode);
      if (existing && existing.id !== id) {
        throw new ConflictException('Permission code already exists.');
      }
    }

    return this.permissionsRepository.update(id, {
      code: dto.code?.trim().toUpperCase(),
      name: dto.name?.trim(),
      description: dto.description === null ? null : dto.description?.trim(),
      module: dto.module === null ? null : dto.module?.trim().toLowerCase(),
    });
  }
}
