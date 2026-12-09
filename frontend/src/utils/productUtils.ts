export type ProductSaleType = 'RESTAURANTE' | 'TIENDA';

export interface ProductLike {
  productType?: string;
  tags?: string[] | any;
  category?: { name?: string } | any;
  categoryName?: string;
  categoryId?: string;
}

/**
 * Determina si un producto o item de comanda corresponde a la Tienda / Despensa (sin preparación en cocina).
 */
export const isStoreProduct = (product?: ProductLike | null, categoryName?: string): boolean => {
  if (!product) return false;
  if (product.productType === 'TIENDA') return true;
  if (categoryName && (categoryName.toLowerCase().includes('tienda') || categoryName.toLowerCase().includes('despensa'))) {
    return true;
  }
  if (typeof product.categoryName === 'string') {
    const catLower = product.categoryName.toLowerCase();
    if (catLower.includes('tienda') || catLower.includes('despensa') || catLower.includes('minimarket')) return true;
  }
  if (product.category && typeof product.category.name === 'string') {
    const catLower = product.category.name.toLowerCase();
    if (catLower.includes('tienda') || catLower.includes('despensa') || catLower.includes('minimarket')) return true;
  }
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

const DISMISSED_RECIPE_PRODUCTS_KEY = 'sesamo_dismissed_recipe_products';

export const getDismissedRecipeProductIds = (): Set<string> => {
  try {
    const raw = localStorage.getItem(DISMISSED_RECIPE_PRODUCTS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
};

export const dismissRecipeForProduct = (productId: string) => {
  if (!productId) return;
  try {
    const set = getDismissedRecipeProductIds();
    set.add(String(productId));
    localStorage.setItem(DISMISSED_RECIPE_PRODUCTS_KEY, JSON.stringify(Array.from(set)));
    window.dispatchEvent(new CustomEvent('sesamo_recipes_updated'));
  } catch {}
};

export const restoreRecipeForProduct = (productId: string) => {
  if (!productId) return;
  try {
    const set = getDismissedRecipeProductIds();
    if (set.delete(String(productId))) {
      localStorage.setItem(DISMISSED_RECIPE_PRODUCTS_KEY, JSON.stringify(Array.from(set)));
      window.dispatchEvent(new CustomEvent('sesamo_recipes_updated'));
    }
  } catch {}
};
