import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { FRANCHISE_PORTAL_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ConfirmWithdrawalDto } from './dto/confirm-withdrawal.dto';
import { CreateWithdrawalDto } from './dto/create-withdrawal.dto';
import { WithdrawalsService } from './withdrawals.service';

@Roles(...FRANCHISE_PORTAL_ROLES)
@Controller('withdrawals')
export class WithdrawalsController {
  constructor(private readonly withdrawalsService: WithdrawalsService) {}

  @Post()
  create(@Body() dto: CreateWithdrawalDto, @CurrentUser() user: AuthenticatedUser) {
    return this.withdrawalsService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.withdrawalsService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.withdrawalsService.findById(id, user);
  }

  @Post(':id/confirm')
  confirm(@Param('id') id: string, @Body() dto: ConfirmWithdrawalDto, @CurrentUser() user: AuthenticatedUser) {
    return this.withdrawalsService.confirm(id, dto, user);
  }
}
