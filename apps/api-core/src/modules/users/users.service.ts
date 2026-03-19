import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { Prisma, User } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersRepository } from './users.repository';

type SanitizedUser = Omit<User, 'passwordHash'>;

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly prisma: PrismaService,
  ) {}

  async create(dto: CreateUserDto): Promise<SanitizedUser> {
    await this.assertCompanyExists(dto.companyId);

    const existingByEmail = await this.usersRepository.findByEmail(dto.email);
    if (existingByEmail) {
      throw new ConflictException('Email already exists.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.usersRepository.create({
      company: dto.companyId ? { connect: { id: dto.companyId } } : undefined,
      fullName: dto.fullName,
      email: dto.email.toLowerCase().trim(),
      passwordHash,
      role: dto.role,
    });

    return this.sanitize(user);
  }

  async findMany(): Promise<SanitizedUser[]> {
    const users = await this.usersRepository.findMany();
    return users.map((user) => this.sanitize(user));
  }

  async findById(id: string): Promise<SanitizedUser> {
    const user = await this.usersRepository.findById(id);
    if (!user) {
      throw new NotFoundException('User not found.');
    }

    return this.sanitize(user);
  }

  findAuthUserByEmail(email: string) {
    return this.usersRepository.findByEmail(email.toLowerCase().trim());
  }

  async update(id: string, dto: UpdateUserDto): Promise<SanitizedUser> {
    await this.assertUserExists(id);
    await this.assertCompanyExists(dto.companyId);

    const data: Prisma.UserUpdateInput = {
      fullName: dto.fullName,
      email: dto.email?.toLowerCase().trim(),
      role: dto.role,
      isActive: dto.isActive,
    };

    if (dto.companyId !== undefined) {
      data.company = dto.companyId ? { connect: { id: dto.companyId } } : { disconnect: true };
    }

    if (dto.password) {
      data.passwordHash = await bcrypt.hash(dto.password, 10);
    }

    const updated = await this.usersRepository.update(id, data);
    return this.sanitize(updated);
  }

  private sanitize<T extends User>(user: T): SanitizedUser {
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return safeUser;
  }

  private async assertUserExists(id: string): Promise<void> {
    const user = await this.usersRepository.findById(id);
    if (!user) {
      throw new NotFoundException('User not found.');
    }
  }

  private async assertCompanyExists(companyId?: string | null): Promise<void> {
    if (!companyId) {
      return;
    }

    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, isActive: true },
    });

    if (!company || !company.isActive) {
      throw new NotFoundException('Company not found or inactive.');
    }
  }
}
