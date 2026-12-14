import { Controller, Get, Post, Put, Patch, Delete, Param, Body, Headers, ForbiddenException } from '@nestjs/common';
import { ProductsService } from './products.service.js';
import { resolveActorRole } from '../common/utils/jwt.util.js';

const CATALOG_WRITE_ROLES = ['ADMINISTRADOR', 'ADMIN', 'GERENTE', 'INVENTARIO', 'COCINA'];

const assertCatalogWrite = (authHeader?: string, role?: string, msg = 'No tienes permisos para modificar el catálogo') => {
  const effectiveRole = resolveActorRole(authHeader, role);
  if (!CATALOG_WRITE_ROLES.includes(effectiveRole || '')) {
    throw new ForbiddenException(msg);
  }
};

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  getAllProducts() {
    return this.productsService.findAllProducts();
  }

  @Post()
  createProduct(
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertCatalogWrite(authHeader, role, 'No tienes permisos para agregar productos');
    return this.productsService.createProduct(body);
  }

  @Put(':id')
  updateProduct(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertCatalogWrite(authHeader, role, 'No tienes permisos para editar productos');
    return this.productsService.updateProduct(id, body);
  }

  @Patch(':id')
  patchProduct(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertCatalogWrite(authHeader, role, 'No tienes permisos para editar productos');
    return this.productsService.updateProduct(id, body);
  }

  @Delete(':id')
  deleteProduct(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertCatalogWrite(authHeader, role, 'No tienes permisos para eliminar productos');
    return this.productsService.deleteProduct(id);
  }
}

@Controller('categories')
export class CategoriesController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  getAllCategories() {
    return this.productsService.findAllCategories();
  }

  @Post()
  createCategory(
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertCatalogWrite(authHeader, role, 'No tienes permisos para agregar categorías');
    return this.productsService.createCategory(body);
  }

  @Put(':id')
  updateCategory(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertCatalogWrite(authHeader, role, 'No tienes permisos para editar categorías');
    return this.productsService.updateCategory(id, body);
  }

  @Patch(':id')
  patchCategory(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertCatalogWrite(authHeader, role, 'No tienes permisos para editar categorías');
    return this.productsService.updateCategory(id, body);
  }

  @Delete(':id')
  deleteCategory(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertCatalogWrite(authHeader, role, 'No tienes permisos para eliminar categorías');
    return this.productsService.deleteCategory(id);
  }
}

