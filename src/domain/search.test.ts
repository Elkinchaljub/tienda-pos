import { describe, expect, it } from 'vitest';
import { findByBarcode, searchProducts, type SearchableProduct } from './search';

function product(partial: Partial<SearchableProduct> & Pick<SearchableProduct, 'name'>): SearchableProduct {
  return {
    barcode: '7700000000000',
    category: 'Abarrotes',
    favorite: false,
    active: true,
    ...partial,
  };
}

describe('searchProducts', () => {
  const catalog = [
    product({ name: 'Café Sello Rojo', favorite: true, barcode: '7701000000018' }),
    product({ name: 'Panela redonda', category: 'Abarrotes', barcode: '7701000000025' }),
    product({ name: 'Coca-Cola 400 ml', category: 'Bebidas', favorite: true, barcode: '7701000000032' }),
    product({ name: 'Jabón oculto', active: false, barcode: '7701000000049' }),
  ];

  it('matches names without accents and barcodes', () => {
    expect(searchProducts(catalog, 'cafe').map((item) => item.name)).toEqual(['Café Sello Rojo']);
    expect(searchProducts(catalog, '7701000000032').map((item) => item.name)).toEqual(['Coca-Cola 400 ml']);
    expect(searchProducts(catalog, 'jabon')).toEqual([]);
  });

  it('floats favorites and can filter by category', () => {
    expect(searchProducts(catalog, '').map((item) => item.name)).toEqual([
      'Café Sello Rojo',
      'Coca-Cola 400 ml',
      'Panela redonda',
    ]);
    expect(searchProducts(catalog, '', 'Favoritos').map((item) => item.name)).toEqual([
      'Café Sello Rojo',
      'Coca-Cola 400 ml',
    ]);
    expect(searchProducts(catalog, '', 'Bebidas').map((item) => item.name)).toEqual(['Coca-Cola 400 ml']);
  });

  it('finds an exact barcode', () => {
    expect(findByBarcode(catalog, '7701000000025')?.name).toBe('Panela redonda');
    expect(findByBarcode(catalog, '7701000000049')).toBeUndefined();
  });

  it('answers a 2,000 product search quickly', () => {
    const many: SearchableProduct[] = Array.from({ length: 2000 }, (_, index) =>
      product({
        name: `Producto ${index} arroz café`,
        barcode: String(770_000_000_000 + index),
        favorite: index % 20 === 0,
        category: index % 2 === 0 ? 'Abarrotes' : 'Bebidas',
      }),
    );
    const started = performance.now();
    const found = searchProducts(many, 'arroz');
    const elapsed = performance.now() - started;
    expect(found.length).toBe(2000);
    expect(elapsed).toBeLessThan(200);
    const byCode = searchProducts(many, String(770_000_000_050));
    expect(byCode).toHaveLength(1);
  });
});
