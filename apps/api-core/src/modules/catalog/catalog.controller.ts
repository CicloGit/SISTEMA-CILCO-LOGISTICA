import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import {
  ADMIN_ONLY_ROLES,
  ALL_AUTHENTICATED_ROLES,
} from '../auth/authorization.constants';
import { Roles } from '../auth/decorators/roles.decorator';
import { CatalogService } from './catalog.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Roles(...ALL_AUTHENTICATED_ROLES)
@Controller('catalog/products')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Post()
  @Roles(...ADMIN_ONLY_ROLES)
  create(@Body() dto: CreateProductDto) {
    return this.catalogService.create(dto);
  }

  @Get()
  findMany() {
    return this.catalogService.findMany();
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.catalogService.findById(id);
  }

  @Patch(':id')
  @Roles(...ADMIN_ONLY_ROLES)
  update(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.catalogService.update(id, dto);
  }
}
