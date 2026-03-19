import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { SUPPLY_ACCESS_ROLES } from '../auth/authorization.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateSupplierOfferDto } from './dto/create-supplier-offer.dto';
import { CreateSupplyRequestDto } from './dto/create-supply-request.dto';
import { UpdateSupplyRequestStatusDto } from './dto/update-supply-request-status.dto';
import { SuppliersService } from './suppliers.service';

@Roles(...SUPPLY_ACCESS_ROLES)
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Post('offers')
  createOffer(@Body() dto: CreateSupplierOfferDto, @CurrentUser() user: AuthenticatedUser) {
    return this.suppliersService.createOffer(dto, user);
  }

  @Get('offers')
  findOffers(@CurrentUser() user: AuthenticatedUser) {
    return this.suppliersService.findOffers(user);
  }

  @Post('supply-requests')
  createSupplyRequest(@Body() dto: CreateSupplyRequestDto, @CurrentUser() user: AuthenticatedUser) {
    return this.suppliersService.createSupplyRequest(dto, user);
  }

  @Get('supply-requests')
  findSupplyRequests(@CurrentUser() user: AuthenticatedUser) {
    return this.suppliersService.findSupplyRequests(user);
  }

  @Patch('supply-requests/:id/status')
  updateSupplyRequestStatus(
    @Param('id') id: string,
    @Body() dto: UpdateSupplyRequestStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.suppliersService.updateSupplyRequestStatus(id, dto, user);
  }
}
