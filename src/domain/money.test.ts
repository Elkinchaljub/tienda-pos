import { describe, expect, it } from 'vitest';
import {
  abonoResult,
  buildCostAlert,
  canChargeFiado,
  cashPresets,
  changeDue,
  costAlertSentence,
  creditRoom,
  drawerBreakdown,
  drawerDifference,
  expectedDrawer,
  formatCOP,
  inventoryAtCost,
  lineProfit,
  lineRevenue,
  marginPercent,
  remainingToPay,
  roundBarrio,
  saleTotal,
  suggestedPrice,
} from './money';

describe('formatCOP', () => {
  it('uses pesos without decimals and a dot as thousands separator', () => {
    expect(formatCOP(0)).toBe('$0');
    expect(formatCOP(500)).toBe('$500');
    expect(formatCOP(1500)).toBe('$1.500');
    expect(formatCOP(1_000_000)).toBe('$1.000.000');
    expect(formatCOP(183_300_000)).toBe('$183.300.000');
    expect(formatCOP(-2500)).toBe('-$2.500');
    expect(formatCOP(1500.4)).toBe('$1.500');
    expect(formatCOP(1500.6)).toBe('$1.501');
  });
});

describe('sale totals and change', () => {
  it('rounds each line to the nearest peso, including fractions', () => {
    expect(lineRevenue(2, 3000)).toBe(6000);
    expect(lineRevenue(0.5, 3500)).toBe(1750);
    expect(lineRevenue(0.25, 3500)).toBe(875);
    expect(lineRevenue(0.5, 2501)).toBe(1251);
    expect(saleTotal([
      { qty: 2, price: 3000 },
      { qty: 0.5, price: 4000 },
    ])).toBe(8000);
  });

  it('keeps profit tied to rounded revenue and cost', () => {
    expect(lineProfit(0.5, 4000, 2500)).toBe(2000 - 1250);
    expect(lineProfit(3, 800, 500)).toBe(900);
  });

  it('calculates change and the missing amount', () => {
    expect(changeDue(7300, 10000)).toEqual({ change: 2700, shortfall: 0 });
    expect(changeDue(7300, 7300)).toEqual({ change: 0, shortfall: 0 });
    expect(changeDue(7300, 7000)).toEqual({ change: 0, shortfall: 300 });
  });

  it('tracks what is left to pay on a mixed tender', () => {
    expect(remainingToPay(6000, [{ amount: 2000 }, { amount: 4000 }])).toBe(0);
    expect(remainingToPay(6000, [{ amount: 1000 }])).toBe(5000);
  });

  it('offers exact cash and the next bills', () => {
    expect(cashPresets(7300)).toEqual([7300, 8000, 10000, 20000, 50000, 100000]);
  });
});

describe('margins and suggested barrio prices', () => {
  it('computes margin on the sale price', () => {
    expect(marginPercent(8200, 10000)).toBeCloseTo(18);
    expect(marginPercent(8856, 10000)).toBeCloseTo(11.44);
    expect(marginPercent(0, 10000)).toBeNull();
  });

  it('rounds to $50 under $1.000 and to $100 from $1.000 up', () => {
    expect(roundBarrio(24)).toBe(0);
    expect(roundBarrio(25)).toBe(50);
    expect(roundBarrio(75)).toBe(100);
    expect(roundBarrio(975)).toBe(1000);
    expect(roundBarrio(1000)).toBe(1000);
    expect(roundBarrio(1020)).toBe(1000);
    expect(roundBarrio(1050)).toBe(1100);
    expect(roundBarrio(4375)).toBe(4400);
    expect(roundBarrio(10800)).toBe(10800);
  });

  it('matches the oil example: +8% cost, margin 18% to 11%, suggested $10.800', () => {
    const alert = buildCostAlert({
      productId: 'aceite',
      productName: 'El aceite',
      previousCost: 8200,
      newCost: 8856,
      price: 10000,
    });
    expect(alert).not.toBeNull();
    expect(alert!.increasePct).toBeCloseTo(8);
    expect(alert!.previousMarginPct).toBeCloseTo(18);
    expect(alert!.newMarginPct).toBeCloseTo(11.44);
    expect(alert!.suggestedPrice).toBe(10800);
    expect(costAlertSentence(alert!)).toBe(
      'El aceite te subió 8 %. Tu margen bajó de 18 % a 11 %.',
    );
    expect(suggestedPrice(8856, 8200, 10000)).toBe(10800);
  });

  it('does not alert when the cost did not go up', () => {
    expect(buildCostAlert({
      productId: 'a',
      productName: 'Arroz',
      previousCost: 2000,
      newCost: 2000,
      price: 3500,
    })).toBeNull();
    expect(buildCostAlert({
      productId: 'a',
      productName: 'Arroz',
      previousCost: 2000,
      newCost: 1800,
      price: 3500,
    })).toBeNull();
    expect(buildCostAlert({
      productId: 'a',
      productName: 'Arroz',
      previousCost: 0,
      newCost: 1800,
      price: 3500,
    })).toBeNull();
  });

  it('never suggests a price below the new cost', () => {
    expect(suggestedPrice(1020, 980, 1000)).toBe(1100);
    expect(suggestedPrice(180, 150, 100)).toBe(200);
  });

  it('suggests $4.400 to hold the margin when rice goes from $2.000 to $2.500', () => {
    const alert = buildCostAlert({
      productId: 'arroz',
      productName: 'Arroz',
      previousCost: 2000,
      newCost: 2500,
      price: 3500,
    });
    expect(alert!.increasePct).toBeCloseTo(25);
    expect(alert!.suggestedPrice).toBe(4400);
  });
});

describe('fiado balances', () => {
  it('blocks a charge that would pass the limit and accepts one that fits', () => {
    expect(creditRoom(50_000, 80_000)).toBe(30_000);
    expect(canChargeFiado(50_000, 80_000, 30_000)).toBe(true);
    expect(canChargeFiado(50_000, 80_000, 30_001)).toBe(false);
    expect(canChargeFiado(80_000, 80_000, 1)).toBe(false);
  });

  it('rejects an abono bigger than the debt and reduces the balance', () => {
    expect(abonoResult(15_000, 5_000)).toEqual({ ok: true, balance: 10_000 });
    expect(abonoResult(15_000, 15_000)).toEqual({ ok: true, balance: 0 });
    expect(abonoResult(15_000, 15_001).ok).toBe(false);
    expect(abonoResult(15_000, 0).ok).toBe(false);
  });
});

describe('caja closing', () => {
  it('separates business cash, personal expenses and withdrawals', () => {
    const breakdown = drawerBreakdown([
      { type: 'base', amount: 100_000 },
      { type: 'venta_efectivo', amount: 50_000 },
      { type: 'abono_efectivo', amount: 20_000 },
      { type: 'gasto_negocio', amount: -10_000 },
      { type: 'gasto_personal', amount: -5_000 },
      { type: 'retiro', amount: -15_000 },
      { type: 'compra_efectivo', amount: -8_000 },
    ]);
    expect(breakdown.expected).toBe(132_000);
    expect(breakdown.gastosNegocio).toBe(-10_000);
    expect(breakdown.gastosPersonales).toBe(-5_000);
    expect(breakdown.retiros).toBe(-15_000);
    const parts =
      breakdown.base +
      breakdown.ventasEfectivo +
      breakdown.abonosEfectivo +
      breakdown.gastosNegocio +
      breakdown.gastosPersonales +
      breakdown.retiros +
      breakdown.compras +
      breakdown.anulacionesVenta +
      breakdown.anulacionesAbono;
    expect(parts).toBe(breakdown.expected);
    expect(expectedDrawer([{ amount: 132_000 }, { amount: -10_000 }])).toBe(122_000);
  });

  it('reports the difference between counted and expected cash', () => {
    expect(drawerDifference(132_000, 130_000)).toBe(-2_000);
    expect(drawerDifference(132_000, 132_000)).toBe(0);
    expect(drawerDifference(132_000, 135_000)).toBe(3_000);
  });
});

describe('inventory value', () => {
  it('values stock at cost and ignores inactive or negative stock', () => {
    expect(inventoryAtCost([
      { active: true, stock: 10, cost: 2000 },
      { active: true, stock: 0.5, cost: 2500 },
      { active: false, stock: 100, cost: 9999 },
      { active: true, stock: -2, cost: 500 },
    ])).toBe(20_000 + 1250);
  });
});
