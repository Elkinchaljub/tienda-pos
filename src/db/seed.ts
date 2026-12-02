import type { ProductRecord, Unit } from '../domain/types';
import { newId } from '../domain/pin';

export const CATEGORIES = [
  'Abarrotes',
  'Granos',
  'Lácteos',
  'Bebidas',
  'Snacks',
  'Panadería',
  'Proteínas',
  'Aseo',
  'Dulces',
  'Otros',
] as const;

interface SeedItem {
  name: string;
  category: (typeof CATEGORIES)[number];
  emoji: string;
  unit: Unit;
  fraction?: boolean;
  price: number;
  cost: number;
  stock: number;
  min: number;
  favorite?: boolean;
}

/**
 * Illustrative neighborhood prices, not a live price list.
 * Barcodes use the Colombia GS1 prefix 770 plus a valid check digit.
 */
const ITEMS: SeedItem[] = [
  { name: 'Arroz Diana 500 g', category: 'Abarrotes', emoji: '🍚', unit: 'und', price: 3200, cost: 2600, stock: 24, min: 6, favorite: true },
  { name: 'Arroz a granel', category: 'Granos', emoji: '🍚', unit: 'lb', fraction: true, price: 2800, cost: 2200, stock: 40, min: 8, favorite: true },
  { name: 'Aceite Premier 1000 ml', category: 'Abarrotes', emoji: '🫒', unit: 'und', price: 14500, cost: 11800, stock: 12, min: 4, favorite: true },
  { name: 'Aceite Premier 3000 ml', category: 'Abarrotes', emoji: '🫒', unit: 'und', price: 36000, cost: 30000, stock: 6, min: 2 },
  { name: 'Azúcar Manuelita 500 g', category: 'Abarrotes', emoji: '🧂', unit: 'und', price: 3000, cost: 2400, stock: 18, min: 5 },
  { name: 'Azúcar a granel', category: 'Granos', emoji: '🧂', unit: 'lb', fraction: true, price: 2600, cost: 2000, stock: 30, min: 6 },
  { name: 'Panela redonda', category: 'Abarrotes', emoji: '🟤', unit: 'und', fraction: true, price: 4000, cost: 2800, stock: 15, min: 4, favorite: true },
  { name: 'Sal Refisal 500 g', category: 'Abarrotes', emoji: '🧂', unit: 'und', price: 1800, cost: 1200, stock: 14, min: 4 },
  { name: 'Café Sello Rojo 125 g', category: 'Abarrotes', emoji: '☕', unit: 'und', price: 7500, cost: 6000, stock: 16, min: 4, favorite: true },
  { name: 'Chocolate Corona 500 g', category: 'Abarrotes', emoji: '🍫', unit: 'und', price: 9800, cost: 7600, stock: 8, min: 3 },
  { name: 'Pasta Doria 250 g', category: 'Abarrotes', emoji: '🍝', unit: 'und', price: 2800, cost: 1900, stock: 20, min: 6 },
  { name: 'Atún Van Camps 160 g', category: 'Abarrotes', emoji: '🐟', unit: 'und', price: 6900, cost: 5400, stock: 2, min: 6 },
  { name: 'Sardinas en lata', category: 'Abarrotes', emoji: '🐟', unit: 'und', price: 4500, cost: 3200, stock: 10, min: 4 },
  { name: 'Lenteja a granel', category: 'Granos', emoji: '🫘', unit: 'lb', fraction: true, price: 4200, cost: 3200, stock: 18, min: 4 },
  { name: 'Frijol bola roja', category: 'Granos', emoji: '🫘', unit: 'lb', fraction: true, price: 4800, cost: 3600, stock: 16, min: 4 },
  { name: 'Harina PAN 1 kg', category: 'Granos', emoji: '🌽', unit: 'und', price: 7200, cost: 5600, stock: 10, min: 3 },
  { name: 'Avena Quaker 500 g', category: 'Granos', emoji: '🥣', unit: 'und', price: 6500, cost: 4900, stock: 8, min: 3 },
  { name: 'Leche Alquería 1100 ml', category: 'Lácteos', emoji: '🥛', unit: 'und', price: 5200, cost: 4300, stock: 3, min: 8, favorite: true },
  { name: 'Leche en bolsa 900 ml', category: 'Lácteos', emoji: '🥛', unit: 'und', price: 4500, cost: 3600, stock: 12, min: 6 },
  { name: 'Queso campesino', category: 'Lácteos', emoji: '🧀', unit: 'lb', fraction: true, price: 9000, cost: 7000, stock: 6, min: 2 },
  { name: 'Huevo por unidad', category: 'Proteínas', emoji: '🥚', unit: 'und', price: 700, cost: 500, stock: 48, min: 12, favorite: true },
  { name: 'Cubeta de huevos x30', category: 'Proteínas', emoji: '🥚', unit: 'und', price: 18500, cost: 15000, stock: 4, min: 1 },
  { name: 'Coca-Cola 400 ml', category: 'Bebidas', emoji: '🥤', unit: 'und', price: 3500, cost: 2500, stock: 24, min: 8, favorite: true },
  { name: 'Coca-Cola 1.5 L', category: 'Bebidas', emoji: '🥤', unit: 'und', price: 7500, cost: 5600, stock: 10, min: 3 },
  { name: 'Postobón 400 ml', category: 'Bebidas', emoji: '🥤', unit: 'und', price: 2800, cost: 1900, stock: 18, min: 6 },
  { name: 'Colombiana 350 ml', category: 'Bebidas', emoji: '🥤', unit: 'und', price: 2500, cost: 1600, stock: 16, min: 6 },
  { name: 'Agua Cristal 600 ml', category: 'Bebidas', emoji: '💧', unit: 'und', price: 2000, cost: 1200, stock: 20, min: 6 },
  { name: 'Pony Malta 330 ml', category: 'Bebidas', emoji: '🍺', unit: 'und', price: 3000, cost: 2100, stock: 12, min: 4 },
  { name: 'Jugo Hit 200 ml', category: 'Bebidas', emoji: '🧃', unit: 'und', price: 1800, cost: 1100, stock: 15, min: 5 },
  { name: 'Pan tajado', category: 'Panadería', emoji: '🍞', unit: 'und', price: 6200, cost: 4500, stock: 8, min: 2, favorite: true },
  { name: 'Arepa blanca x5', category: 'Panadería', emoji: '🫓', unit: 'und', price: 4800, cost: 3200, stock: 10, min: 3 },
  { name: 'Galletas Festival', category: 'Snacks', emoji: '🍪', unit: 'und', price: 1800, cost: 1100, stock: 20, min: 6 },
  { name: 'Chocoramo', category: 'Snacks', emoji: '🍰', unit: 'und', price: 2800, cost: 1800, stock: 14, min: 4 },
  { name: 'Papas Margarita', category: 'Snacks', emoji: '🥔', unit: 'und', price: 2500, cost: 1600, stock: 16, min: 5 },
  { name: 'Chocolatina Jet', category: 'Dulces', emoji: '🍫', unit: 'und', price: 1200, cost: 700, stock: 24, min: 8 },
  { name: 'Bon Bon Bum', category: 'Dulces', emoji: '🍭', unit: 'und', price: 500, cost: 250, stock: 40, min: 10 },
  { name: 'Cigarrillo suelto', category: 'Dulces', emoji: '🚬', unit: 'und', price: 800, cost: 500, stock: 30, min: 10, favorite: true },
  { name: 'Jabón Rey', category: 'Aseo', emoji: '🧼', unit: 'und', price: 3800, cost: 2600, stock: 10, min: 3 },
  { name: 'Detergente Fab 500 g', category: 'Aseo', emoji: '🫧', unit: 'und', price: 6200, cost: 4500, stock: 8, min: 2 },
  { name: 'Crema dental Colgate', category: 'Aseo', emoji: '🦷', unit: 'und', price: 5500, cost: 3800, stock: 7, min: 2 },
  { name: 'Papel higiénico Familia', category: 'Aseo', emoji: '🧻', unit: 'und', price: 2800, cost: 1800, stock: 12, min: 4 },
  { name: 'Blanqueador 1000 ml', category: 'Aseo', emoji: '🧴', unit: 'und', price: 4200, cost: 2800, stock: 6, min: 2 },
];

export const CATALOG_SIZE = ITEMS.length;

function ean13(base12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(base12[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return base12 + String((10 - (sum % 10)) % 10);
}

export function buildCatalog(storeId: string): ProductRecord[] {
  return ITEMS.map((item, index) => ({
    id: newId(),
    storeId,
    barcode: ean13(`7701001${String(index + 1).padStart(5, '0')}`),
    name: item.name,
    category: item.category,
    unit: item.unit,
    allowsFraction: Boolean(item.fraction),
    cost: item.cost,
    price: item.price,
    stock: item.stock,
    minStock: item.min,
    favorite: Boolean(item.favorite),
    emoji: item.emoji,
    photo: null,
    active: true,
    createdAt: '',
    updatedAt: '',
    version: 0,
    syncStatus: 'pending',
  }));
}
