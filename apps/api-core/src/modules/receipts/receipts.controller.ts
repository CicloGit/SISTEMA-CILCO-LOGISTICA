import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { FRANCHISE_PORTAL_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateReceiptDto } from './dto/create-receipt.dto';
import { RejectReceiptDto } from './dto/reject-receipt.dto';
import { ValidateReceiptDto } from './dto/validate-receipt.dto';
import { ReceiptsService } from './receipts.service';

@Roles(...FRANCHISE_PORTAL_ROLES)
@Controller('receipts')
export class ReceiptsController {
  constructor(private readonly receiptsService: ReceiptsService) {}

  @Post()
  create(@Body() dto: CreateReceiptDto, @CurrentUser() user: AuthenticatedUser) {
    return this.receiptsService.create(dto, user);
  }

  @Get()
  findMany(@CurrentUser() user: AuthenticatedUser) {
    return this.receiptsService.findMany(user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.receiptsService.findById(id, user);
  }

  @Post(':id/validate')
  validate(@Param('id') id: string, @Body() dto: ValidateReceiptDto, @CurrentUser() user: AuthenticatedUser) {
    return this.receiptsService.validate(id, dto, user);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() dto: RejectReceiptDto, @CurrentUser() user: AuthenticatedUser) {
    return this.receiptsService.reject(id, dto, user);
  }
}
