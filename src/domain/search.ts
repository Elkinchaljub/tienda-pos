export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export interface SearchableProduct {
  name: string;
  barcode: string;
  category: string;
  favorite: boolean;
  active: boolean;
}

export function searchProducts<T extends SearchableProduct>(products: T[], query: string, category?: string): T[] {
  let list = products.filter((product) => product.active);
  const q = normalize(query);
  if (!q && category && category !== 'Todos') {
    list = category === 'Favoritos' ? list.filter((product) => product.favorite) : list.filter((product) => product.category === category);
  }
  if (q) {
    const digits = /^\d+$/.test(q);
    list = list.filter((product) => {
      if (digits && product.barcode.includes(q)) return true;
      return normalize(product.name).includes(q) || normalize(product.category).includes(q);
    });
  }
  return list.sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    return a.name.localeCompare(b.name, 'es');
  });
}

export function findByBarcode<T extends SearchableProduct>(products: T[], code: string): T | undefined {
  const trimmed = code.trim();
  if (!trimmed) return undefined;
  return products.find((product) => product.active && product.barcode === trimmed);
}
