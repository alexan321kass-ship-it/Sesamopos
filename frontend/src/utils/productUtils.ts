export type ProductSaleType = 'RESTAURANTE' | 'TIENDA';

export interface ProductLike {
  productType?: string;
  tags?: string[] | any;
  category?: { name?: string } | any;
  categoryId?: string;
}

/**
 * Determina si un producto o item de comanda corresponde a la Tienda / Despensa (sin preparación en cocina).
 */
export const isStoreProduct = (product?: ProductLike | null): boolean => {
  if (!product) return false;
  if (product.productType === 'TIENDA') return true;
  if (Array.isArray(product.tags)) {
    return product.tags.some(t => {
      if (typeof t !== 'string') return false;
      const lower = t.toLowerCase();
      return lower.includes('tienda') || lower.includes('despensa') || lower.includes('minimarket');
    });
  }
  return false;
};

/**
 * Determina si un producto corresponde a comida / bebida preparada del Restaurante (con preparación en cocina).
 */
export const isRestaurantProduct = (product?: ProductLike | null): boolean => {
  return !isStoreProduct(product);
};

/**
 * Retorna el tipo de venta normalizado.
 */
export const getProductSaleType = (product?: ProductLike | null): ProductSaleType => {
  return isStoreProduct(product) ? 'TIENDA' : 'RESTAURANTE';
};
