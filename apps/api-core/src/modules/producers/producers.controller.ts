import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { PRODUCER_PORTAL_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateProducerProfileDto } from './dto/create-producer-profile.dto';
import { UpdateProducerProfileDto } from './dto/update-producer-profile.dto';
import { ProducersService } from './producers.service';

@Roles(...PRODUCER_PORTAL_ROLES)
@Controller('producers')
export class ProducersController {
  constructor(private readonly producersService: ProducersService) {}

  @Post('profiles')
  createProfile(@Body() dto: CreateProducerProfileDto, @CurrentUser() user: AuthenticatedUser) {
    return this.producersService.createProfile(dto, user);
  }

  @Get('profiles')
  findProfiles(@CurrentUser() user: AuthenticatedUser) {
    return this.producersService.findProfiles(user);
  }

  @Get('profiles/:id')
  findProfileById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.producersService.findProfileById(id, user);
  }

  @Patch('profiles/:id')
  updateProfile(@Param('id') id: string, @Body() dto: UpdateProducerProfileDto, @CurrentUser() user: AuthenticatedUser) {
    return this.producersService.updateProfile(id, dto, user);
  }
}
