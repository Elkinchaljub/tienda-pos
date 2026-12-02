import { describe, expect, it } from 'vitest';
import { buildReport } from './report';

describe('buildReport', () => {
  it('excludes voided sales from revenue and profit and counts them aside', () => {
    const start = new Date('2026-12-02T05:00:00.000Z');
    const end = new Date('2026-12-03T05:00:00.000Z');
    const report = buildReport({
      preset: 'day',
      start,
      end,
      sales: [
        { id: 's1', status: 'completed', total: 6000, createdAt: '2026-12-02T15:00:00.000Z' },
        { id: 's2', status: 'voided', total: 3000, createdAt: '2026-12-02T16:00:00.000Z' },
        { id: 's3', status: 'completed', total: 3000, createdAt: '2026-12-01T15:00:00.000Z' },
      ],
      lines: [
        { saleId: 's1', productId: 'g', name: 'Gaseosa', qty: 2, revenue: 6000, cogs: 4000 },
        { saleId: 's2', productId: 'g', name: 'Gaseosa', qty: 1, revenue: 3000, cogs: 2000 },
      ],
      payments: [
        { saleId: 's1', method: 'efectivo', amount: 2000 },
        { saleId: 's1', method: 'nequi', amount: 4000 },
        { saleId: 's2', method: 'efectivo', amount: 3000 },
      ],
      products: [
        { id: 'g', name: 'Gaseosa', active: true, stock: 10, cost: 2000 },
        { id: 'a', name: 'Arroz', active: true, stock: 4, cost: 2500 },
      ],
      movements: [
        { type: 'gasto_negocio', amount: -5000, createdAt: '2026-12-02T18:00:00.000Z' },
        { type: 'gasto_personal', amount: -3000, createdAt: '2026-12-02T18:10:00.000Z' },
        { type: 'retiro', amount: -1000, createdAt: '2026-12-02T18:20:00.000Z' },
      ],
      abonos: [{ amount: 2000, status: 'completed', createdAt: '2026-12-02T19:00:00.000Z' }],
      purchases: [{ total: 12000, createdAt: '2026-12-02T20:00:00.000Z' }],
      cartera: 4000,
    });

    expect(report.salesCount).toBe(1);
    expect(report.revenue).toBe(6000);
    expect(report.cogs).toBe(4000);
    expect(report.profit).toBe(2000);
    expect(report.averageTicket).toBe(6000);
    expect(report.voids).toBe(1);
    expect(report.byMethod).toEqual([
      { method: 'efectivo', total: 2000, count: 1 },
      { method: 'nequi', total: 4000, count: 1 },
    ]);
    expect(report.top[0]).toMatchObject({ name: 'Gaseosa', qty: 2 });
    expect(report.inventoryCost).toBe(10 * 2000 + 4 * 2500);
    expect(report.gastosNegocio).toBe(5000);
    expect(report.gastosPersonales).toBe(3000);
    expect(report.retiros).toBe(1000);
    expect(report.abonosCollected).toBe(2000);
    expect(report.purchasesTotal).toBe(12000);
    expect(report.cartera).toBe(4000);
  });
});
