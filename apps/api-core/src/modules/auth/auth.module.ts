import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from '../../infrastructure/database/prisma.module';
import { loadApiRuntimeConfig } from '../../infrastructure/config/runtime-config';
import { AuthorizationScopeService } from './authorization-scope.service';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtRolesGuard } from './guards/jwt-roles.guard';

@Global()
@Module({
  imports: [
    PrismaModule,
    UsersModule,
    JwtModule.register({
      secret: loadApiRuntimeConfig().jwtSecret,
      signOptions: { expiresIn: '12h' },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthorizationScopeService,
    JwtRolesGuard,
    {
      provide: APP_GUARD,
      useExisting: JwtRolesGuard,
    },
  ],
  exports: [JwtModule, AuthorizationScopeService],
})
export class AuthModule {}
