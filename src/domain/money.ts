import type { CostAlert, MovementType } from './types';

/**
 * Barrio prices have no centavos.
 * Under $1.000 the step is $50. From $1.000 up the step is $100.
 * Half steps round half away from zero (Math.round).
 */
export const MAX_MONEY = 999_999_999;

export const CASH_BILLS = [2000, 5000, 10000, 20000, 50000, 100000];

export function formatCOP(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded).toString();
  const withDots = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}$${withDots}`;
}

export function roundQty(qty: number): number {
  return Math.round(qty * 1000) / 1000;
}

export function lineRevenue(qty: number, price: number): number {
  return Math.round(qty * price);
}

export function lineCogs(qty: number, cost: number): number {
  return Math.round(qty * cost);
}

export function lineProfit(qty: number, price: number, cost: number): number {
  return lineRevenue(qty, price) - lineCogs(qty, cost);
}

export function saleTotal(lines: { qty: number; price: number }[]): number {
  return lines.reduce((sum, line) => sum + lineRevenue(line.qty, line.price), 0);
}

export function changeDue(
  total: number,
  cashReceived: number,
): { change: number; shortfall: number } {
  const diff = Math.round(cashReceived) - Math.round(total);
  if (diff >= 0) return { change: diff, shortfall: 0 };
  return { change: 0, shortfall: -diff };
}

export function tenderTotal(tenders: { amount: number }[]): number {
  return tenders.reduce((sum, tender) => sum + Math.round(tender.amount), 0);
}

export function remainingToPay(total: number, tenders: { amount: number }[]): number {
  return Math.round(total) - tenderTotal(tenders);
}

/** Gross margin on the sale price: (price − cost) / price. Null when there is no cost yet. */
export function marginPercent(cost: number, price: number): number | null {
  if (price <= 0 || cost <= 0) return null;
  return ((price - cost) / price) * 100;
}

export function roundBarrio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const step = abs < 1000 ? 50 : 100;
  return sign * Math.round(abs / step) * step;
}

/** Smallest barrio price that is still at least `value`. */
export function ceilBarrio(value: number): number {
  if (value <= 0) return 0;
  const step = value < 1000 ? 50 : 100;
  return Math.ceil((value - 1e-9) / step) * step;
}

/**
 * Price that keeps the margin the product had before the cost increase,
 * then snapped to a barrio price. Never suggests selling below the new cost.
 * A product that was already at or below cost gets the new cost rounded up.
 */
export function suggestedPrice(newCost: number, previousCost: number, price: number): number | null {
  if (newCost <= 0 || previousCost <= 0 || price <= 0) return null;
  const margin = (price - previousCost) / price;
  if (margin <= 0) return ceilBarrio(newCost);
  const raw = (newCost * price) / previousCost;
  const rounded = roundBarrio(raw);
  if (rounded >= newCost) return rounded;
  return ceilBarrio(newCost);
}

export function buildCostAlert(input: {
  productId: string;
  productName: string;
  previousCost: number;
  newCost: number;
  price: number;
}): CostAlert | null {
  if (input.previousCost <= 0 || input.newCost <= input.previousCost) return null;
  const increasePct = ((input.newCost - input.previousCost) / input.previousCost) * 100;
  const previousMarginPct =
    input.price > 0 ? ((input.price - input.previousCost) / input.price) * 100 : null;
  const newMarginPct = input.price > 0 ? ((input.price - input.newCost) / input.price) * 100 : null;
  return {
    productId: input.productId,
    productName: input.productName,
    previousCost: input.previousCost,
    newCost: input.newCost,
    previousPrice: input.price,
    increasePct,
    previousMarginPct,
    newMarginPct,
    suggestedPrice: suggestedPrice(input.newCost, input.previousCost, input.price),
  };
}

export function costAlertSentence(alert: CostAlert): string {
  const up = Math.round(alert.increasePct);
  if (alert.previousMarginPct === null || alert.newMarginPct === null) {
    return `${alert.productName} te subió ${up} %.`;
  }
  const before = Math.round(alert.previousMarginPct);
  const after = Math.round(alert.newMarginPct);
  return `${alert.productName} te subió ${up} %. Tu margen bajó de ${before} % a ${after} %.`;
}

export function expectedDrawer(movements: { amount: number }[]): number {
  return movements.reduce((sum, movement) => sum + Math.round(movement.amount), 0);
}

export function drawerDifference(expected: number, counted: number): number {
  return Math.round(counted) - Math.round(expected);
}

const DRAWER_TYPES: MovementType[] = [
  'base',
  'venta_efectivo',
  'abono_efectivo',
  'gasto_negocio',
  'gasto_personal',
  'retiro',
  'compra_efectivo',
  'anulacion_venta',
  'anulacion_abono',
];

export interface DrawerBreakdown {
  base: number;
  ventasEfectivo: number;
  abonosEfectivo: number;
  gastosNegocio: number;
  gastosPersonales: number;
  retiros: number;
  compras: number;
  anulacionesVenta: number;
  anulacionesAbono: number;
  expected: number;
}

export function drawerBreakdown(movements: { type: MovementType; amount: number }[]): DrawerBreakdown {
  for (const movement of movements) {
    if (!DRAWER_TYPES.includes(movement.type)) {
      throw new Error(`Tipo de caja sin desglose: ${movement.type}`);
    }
  }
  const sum = (type: MovementType) =>
    movements.filter((movement) => movement.type === type).reduce((total, movement) => total + movement.amount, 0);
  const breakdown: DrawerBreakdown = {
    base: sum('base'),
    ventasEfectivo: sum('venta_efectivo'),
    abonosEfectivo: sum('abono_efectivo'),
    gastosNegocio: sum('gasto_negocio'),
    gastosPersonales: sum('gasto_personal'),
    retiros: sum('retiro'),
    compras: sum('compra_efectivo'),
    anulacionesVenta: sum('anulacion_venta'),
    anulacionesAbono: sum('anulacion_abono'),
    expected: expectedDrawer(movements),
  };
  return breakdown;
}

export function creditRoom(balance: number, limit: number): number {
  return limit - balance;
}

export function canChargeFiado(balance: number, limit: number, charge: number): boolean {
  return charge <= creditRoom(balance, limit);
}

export function abonoResult(
  balance: number,
  amount: number,
): { ok: true; balance: number } | { ok: false; reason: string } {
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, reason: 'Escribe cuánto abona.' };
  if (amount > balance) return { ok: false, reason: 'El abono es mayor que la deuda.' };
  return { ok: true, balance: balance - amount };
}

export function inventoryAtCost(products: { active: boolean; stock: number; cost: number }[]): number {
  return products
    .filter((product) => product.active)
    .reduce((sum, product) => sum + Math.round(Math.max(0, product.stock) * product.cost), 0);
}

export function cashPresets(total: number): number[] {
  const roundedTotal = Math.round(total);
  const presets = new Set<number>([roundedTotal]);
  for (const bill of CASH_BILLS) {
    if (bill > roundedTotal) presets.add(bill);
    const roundedUp = Math.ceil(roundedTotal / bill) * bill;
    if (roundedUp > roundedTotal) presets.add(roundedUp);
  }
  return [...presets].sort((a, b) => a - b).slice(0, 6);
}

export function formatQty(qty: number): string {
  const q = roundQty(qty);
  const known: Record<string, string> = {
    '0.25': '1/4',
    '0.5': '1/2',
    '0.75': '3/4',
    '1.5': '1 1/2',
  };
  const key = String(q);
  if (known[key]) return known[key];
  if (Math.abs(q - Math.round(q)) < 1e-9) return String(Math.round(q));
  return key.replace('.', ',');
}

export function formatStock(qty: number): string {
  const q = roundQty(qty);
  if (Math.abs(q - Math.round(q)) < 1e-9) return String(Math.round(q));
  return String(q).replace('.', ',');
}

export function isLowStock(product: { active: boolean; stock: number; minStock: number }): boolean {
  return product.active && product.minStock > 0 && product.stock <= product.minStock;
}
