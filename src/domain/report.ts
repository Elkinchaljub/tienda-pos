import { inRange, type ReportPreset } from './dates';
import { inventoryAtCost } from './money';
import type { MovementType, PaymentMethod } from './types';

export interface ReportLine {
  name: string;
  qty: number;
  revenue: number;
}

export interface Report {
  preset: ReportPreset;
  start: string;
  end: string;
  salesCount: number;
  revenue: number;
  cogs: number;
  profit: number;
  averageTicket: number;
  voids: number;
  byMethod: { method: PaymentMethod; total: number; count: number }[];
  top: ReportLine[];
  bottom: ReportLine[];
  inventoryCost: number;
  gastosNegocio: number;
  gastosPersonales: number;
  retiros: number;
  purchasesTotal: number;
  abonosCollected: number;
  cartera: number;
}

interface SaleLike {
  id: string;
  status: 'completed' | 'voided';
  total: number;
  createdAt: string;
}

interface LineLike {
  saleId: string;
  name: string;
  productId: string;
  qty: number;
  revenue: number;
  cogs: number;
}

interface PaymentLike {
  saleId: string;
  method: PaymentMethod;
  amount: number;
}

interface ProductLike {
  id: string;
  name: string;
  active: boolean;
  stock: number;
  cost: number;
}

interface MovementLike {
  type: MovementType;
  amount: number;
  createdAt: string;
}

interface AbonoLike {
  amount: number;
  status: 'completed' | 'voided';
  createdAt: string;
}

interface PurchaseLike {
  total: number;
  createdAt: string;
}

const METHOD_ORDER: PaymentMethod[] = ['efectivo', 'nequi', 'daviplata', 'transferencia', 'fiado'];

export function buildReport(input: {
  preset: ReportPreset;
  start: Date;
  end: Date;
  sales: SaleLike[];
  lines: LineLike[];
  payments: PaymentLike[];
  products: ProductLike[];
  movements: MovementLike[];
  abonos: AbonoLike[];
  purchases: PurchaseLike[];
  cartera: number;
}): Report {
  const { start, end } = input;
  const inPeriod = input.sales.filter((sale) => inRange(sale.createdAt, start, end));
  const completed = inPeriod.filter((sale) => sale.status === 'completed');
  const completedIds = new Set(completed.map((sale) => sale.id));
  const voids = inPeriod.filter((sale) => sale.status === 'voided').length;
  const lines = input.lines.filter((line) => completedIds.has(line.saleId));
  const revenue = completed.reduce((sum, sale) => sum + sale.total, 0);
  const cogs = lines.reduce((sum, line) => sum + line.cogs, 0);
  const salesCount = completed.length;

  const methodTotals = new Map<PaymentMethod, { total: number; count: number }>();
  for (const payment of input.payments) {
    if (!completedIds.has(payment.saleId)) continue;
    const current = methodTotals.get(payment.method) ?? { total: 0, count: 0 };
    current.total += payment.amount;
    current.count += 1;
    methodTotals.set(payment.method, current);
  }

  const sold = new Map<string, ReportLine>();
  for (const line of lines) {
    const current = sold.get(line.productId) ?? { name: line.name, qty: 0, revenue: 0 };
    current.qty += line.qty;
    current.revenue += line.revenue;
    sold.set(line.productId, current);
  }
  const ranked = [...sold.values()].filter((line) => line.qty > 0).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);
  const top = ranked.slice(0, 5);
  const bottom = [...ranked].reverse().slice(0, 5);

  const expense = (type: MovementType) =>
    input.movements
      .filter((movement) => movement.type === type && inRange(movement.createdAt, start, end))
      .reduce((sum, movement) => sum + movement.amount, 0);

  return {
    preset: input.preset,
    start: start.toISOString(),
    end: end.toISOString(),
    salesCount,
    revenue,
    cogs,
    profit: revenue - cogs,
    averageTicket: salesCount === 0 ? 0 : Math.round(revenue / salesCount),
    voids,
    byMethod: METHOD_ORDER.filter((method) => methodTotals.has(method)).map((method) => ({
      method,
      total: methodTotals.get(method)!.total,
      count: methodTotals.get(method)!.count,
    })),
    top,
    bottom: ranked.length > 1 ? bottom : [],
    inventoryCost: inventoryAtCost(input.products),
    gastosNegocio: Math.abs(expense('gasto_negocio')),
    gastosPersonales: Math.abs(expense('gasto_personal')),
    retiros: Math.abs(expense('retiro')),
    purchasesTotal: input.purchases
      .filter((purchase) => inRange(purchase.createdAt, start, end))
      .reduce((sum, purchase) => sum + purchase.total, 0),
    abonosCollected: input.abonos
      .filter((abono) => abono.status === 'completed' && inRange(abono.createdAt, start, end))
      .reduce((sum, abono) => sum + abono.amount, 0),
    cartera: input.cartera,
  };
}
