import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/database';
import { CATALOG_SIZE } from '../db/seed';
import { expectedDrawer, inventoryAtCost } from '../domain/money';
import type { UserRecord } from '../domain/types';
import { LocalTransport, SyncEngine, applyPulled } from '../sync/sync';
import { addCashier, setupStore, unlockWithPin } from './auth';
import { addManualMovement, closeShift, currentShift, openShift, shiftMovements } from './caja';
import { deactivateProduct, saveProduct } from './catalog';
import { createCustomer, registerAbono } from './fiado';
import { applySuggestedPrice, registerPurchase } from './purchases';
import { loadReport } from './reports';
import { checkout, voidSale } from './sales';

const setupInput = {
  storeName: 'Tienda La Esquina',
  ownerName: 'Carmen',
  phone: '3001234567',
  address: 'Calle 10 # 5-20, Montería',
  lat: 8.75,
  lng: -75.88,
  taxRegime: 'no_responsable_iva' as const,
  pin: '1234',
  consent: true,
};

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('store services', () => {
  it('refuses to open a store without Habeas Data consent', async () => {
    await expect(setupStore({ ...setupInput, consent: false })).rejects.toThrow(/autorización/);
    expect(await db.stores.count()).toBe(0);
  });

  it('runs the till from open to close without deleting money records', async () => {
    const { store, owner } = await setupStore(setupInput);
    expect(store.lat).toBe(8.75);
    expect(store.lng).toBe(-75.88);
    expect(store.taxRegime).toBe('no_responsable_iva');
    expect(store.consentVersion).toContain('borrador');
    expect(await db.products.count()).toBe(CATALOG_SIZE);
    expect(await unlockWithPin('0000')).toBeNull();
    expect((await unlockWithPin('1234'))?.id).toBe(owner.id);
    await expect(setupStore(setupInput)).rejects.toThrow(/ya está/);

    const gas = await saveProduct(owner, {
      name: 'Gaseosa prueba',
      price: 3000,
      cost: 2000,
      category: 'Bebidas',
      unit: 'und',
      allowsFraction: false,
      stock: 20,
      minStock: 4,
      favorite: true,
      emoji: '🥤',
      photo: null,
    });
    const rice = await saveProduct(owner, {
      name: 'Arroz prueba',
      price: 4000,
      cost: 2500,
      category: 'Granos',
      unit: 'lb',
      allowsFraction: true,
      stock: 10,
      minStock: 2,
      favorite: false,
      emoji: '🍚',
      photo: null,
    });

    await openShift(owner, 100_000);

    const cashSale = await checkout(owner, {
      lines: [{ productId: gas.id, qty: 2 }],
      tenders: [{ method: 'efectivo', amount: 6000, cashReceived: 10_000 }],
    });
    expect(cashSale.sale.total).toBe(6000);
    expect(cashSale.change).toBe(4000);
    expect(cashSale.sale.number).toBe(1);

    await checkout(owner, {
      lines: [{ productId: gas.id, qty: 1 }],
      tenders: [{ method: 'nequi', amount: 3000 }],
    });
    await checkout(owner, {
      lines: [{ productId: gas.id, qty: 1 }],
      tenders: [{ method: 'daviplata', amount: 3000 }],
    });
    await checkout(owner, {
      lines: [{ productId: gas.id, qty: 1 }],
      tenders: [{ method: 'transferencia', amount: 3000 }],
    });

    const customer = await createCustomer(owner, {
      name: 'Doña Rosa',
      phone: '3015556677',
      address: 'Casa azul',
      creditLimit: 50_000,
      consent: true,
    });
    const fiadoSale = await checkout(owner, {
      lines: [{ productId: gas.id, qty: 2 }],
      tenders: [{ method: 'fiado', amount: 6000 }],
      customerId: customer.id,
    });
    expect((await db.customers.get(customer.id))?.balance).toBe(6000);

    await registerAbono(owner, { customerId: customer.id, amount: 2000, method: 'efectivo' });
    expect((await db.customers.get(customer.id))?.balance).toBe(4000);
    await expect(
      registerAbono(owner, { customerId: customer.id, amount: 9000, method: 'efectivo' }),
    ).rejects.toThrow(/deuda/);

    await expect(
      checkout(owner, {
        lines: [{ productId: gas.id, qty: 16 }],
        tenders: [{ method: 'fiado', amount: 48_000 }],
        customerId: customer.id,
      }),
    ).rejects.toThrow(/cupo/);

    await checkout(owner, {
      lines: [{ productId: gas.id, qty: 1 }],
      tenders: [
        { method: 'efectivo', amount: 1000, cashReceived: 1000 },
        { method: 'nequi', amount: 2000 },
      ],
    });
    const bulk = await checkout(owner, {
      lines: [{ productId: rice.id, qty: 0.5 }],
      tenders: [{ method: 'efectivo', amount: 2000, cashReceived: 2000 }],
    });
    expect(bulk.sale.total).toBe(2000);

    expect((await db.products.get(gas.id))?.stock).toBe(12);
    expect((await db.products.get(rice.id))?.stock).toBe(9.5);

    await voidSale(owner, cashSale.sale.id, 'Error al cobrar');
    expect(await db.sales.count()).toBe(7);
    const voided = await db.sales.get(cashSale.sale.id);
    expect(voided?.status).toBe('voided');
    expect(voided?.voidedBy).toBe(owner.id);
    expect(voided?.changeGiven).toBe(4000);
    expect(await db.payments.where('saleId').equals(cashSale.sale.id).count()).toBe(1);
    expect((await db.products.get(gas.id))?.stock).toBe(14);

    const charges = (
      await db.payments.where('saleId').equals(fiadoSale.sale.id).toArray()
    )
      .filter((payment) => payment.method === 'fiado')
      .reduce((sum, payment) => sum + payment.amount, 0);
    const abonos = await db.abonos.where('customerId').equals(customer.id).toArray();
    const paid = abonos.filter((abono) => abono.status === 'completed').reduce((sum, abono) => sum + abono.amount, 0);
    expect((await db.customers.get(customer.id))?.balance).toBe(charges - paid);
    expect((await db.customers.get(customer.id))?.balance).toBe(4000);

    await addManualMovement(owner, 'gasto_negocio', 5000, 'Servicios');
    await addManualMovement(owner, 'gasto_personal', 3000, 'Mercado de la casa');
    await addManualMovement(owner, 'retiro', 10_000, 'Retiro del dueño');

    const bought = await registerPurchase(owner, {
      supplierName: 'Distribuidora El Río',
      supplierPhone: '3009998877',
      paidFromDrawer: true,
      lines: [{ productId: rice.id, qty: 4, unitCost: 3000 }],
    });
    expect(bought.purchase.total).toBe(12_000);
    expect(bought.alerts).toHaveLength(1);
    expect(bought.alerts[0].increasePct).toBeCloseTo(20);
    expect(bought.alerts[0].previousMarginPct).toBeCloseTo(37.5);
    expect(bought.alerts[0].newMarginPct).toBeCloseTo(25);
    expect(bought.alerts[0].suggestedPrice).toBe(4800);
    expect((await db.products.get(rice.id))?.stock).toBe(13.5);
    expect((await db.products.get(rice.id))?.cost).toBe(3000);

    await applySuggestedPrice(owner, rice.id, bought.alerts[0].suggestedPrice!);
    expect((await db.products.get(rice.id))?.price).toBe(4800);
    const margin = (4800 - 3000) / 4800;
    expect(margin).toBeCloseTo(0.375);

    const productOutbox = await db.outbox
      .filter((row) => row.entity === 'products' && row.entityId === rice.id)
      .toArray();
    expect(productOutbox).toHaveLength(1);
    expect(productOutbox[0].payload).toMatchObject({ price: 4800, cost: 3000 });

    const shift = await currentShift(store.id);
    const movements = await shiftMovements(shift!.id);
    expect(expectedDrawer(movements)).toBe(75_000);

    const report = await loadReport(owner, 'day');
    expect(report.salesCount).toBe(6);
    expect(report.voids).toBe(1);
    expect(report.revenue).toBe(20_000);
    expect(report.cogs).toBe(13_250);
    expect(report.profit).toBe(6750);
    expect(report.averageTicket).toBe(3333);
    expect(report.byMethod).toEqual([
      { method: 'efectivo', total: 3000, count: 2 },
      { method: 'nequi', total: 5000, count: 2 },
      { method: 'daviplata', total: 3000, count: 1 },
      { method: 'transferencia', total: 3000, count: 1 },
      { method: 'fiado', total: 6000, count: 1 },
    ]);
    expect(report.top[0]).toMatchObject({ name: 'Gaseosa prueba', qty: 6 });
    expect(report.bottom[0]).toMatchObject({ name: 'Arroz prueba', qty: 0.5 });
    expect(report.gastosNegocio).toBe(5000);
    expect(report.gastosPersonales).toBe(3000);
    expect(report.retiros).toBe(10_000);
    expect(report.abonosCollected).toBe(2000);
    expect(report.purchasesTotal).toBe(12_000);
    expect(report.cartera).toBe(4000);
    expect(report.inventoryCost).toBe(inventoryAtCost(await db.products.toArray()));

    const closed = await closeShift(owner, 74_000, 'Faltó una moneda');
    expect(closed.expectedCash).toBe(75_000);
    expect(closed.countedCash).toBe(74_000);
    expect(closed.difference).toBe(-1000);
    expect(closed.status).toBe('closed');
    expect(await currentShift(store.id)).toBeUndefined();

    const sameCost = await registerPurchase(owner, {
      supplierName: 'distribuidora el río',
      paidFromDrawer: false,
      lines: [{ productId: gas.id, qty: 5, unitCost: 2000 }],
    });
    expect(sameCost.alerts).toHaveLength(0);
    expect(await db.suppliers.count()).toBe(1);
    await expect(
      registerPurchase(owner, {
        supplierName: 'Otro',
        paidFromDrawer: true,
        lines: [{ productId: gas.id, qty: 1, unitCost: 2000 }],
      }),
    ).rejects.toThrow(/caja/);

    const beforeFlush = await db.outbox.where('storeId').equals(store.id).count();
    expect(beforeFlush).toBeGreaterThan(10);
    const local = await new SyncEngine(db, new LocalTransport()).flush(store.id);
    expect(local.pushed).toBe(0);
    expect(await db.outbox.where('storeId').equals(store.id).count()).toBe(beforeFlush);

    const accepting = {
      id: 'local' as const,
      async push(changes: { id: string }[]) {
        return { accepted: changes.map((change) => change.id) };
      },
      async pull() {
        return { cursor: 'cursor-1', upserts: [] };
      },
    };
    const flushed = await new SyncEngine(db, accepting).flush(store.id);
    expect(flushed.pushed).toBe(beforeFlush);
    expect(await db.outbox.where('storeId').equals(store.id).count()).toBe(0);

    const remoteBase = await db.products.get(gas.id);
    await db.products.update(gas.id, { syncStatus: 'pending', version: 3 });
    expect(
      await applyPulled(db, {
        entity: 'products',
        record: { ...remoteBase!, name: 'Remoto', version: 4, syncStatus: 'synced' },
      }),
    ).toBe('kept-local');
    expect((await db.products.get(gas.id))?.name).toBe('Gaseosa prueba');

    await db.products.update(gas.id, { syncStatus: 'synced', version: 3 });
    expect(
      await applyPulled(db, {
        entity: 'products',
        record: { ...remoteBase!, name: 'Remoto', version: 4, syncStatus: 'synced' },
      }),
    ).toBe('applied');
    expect((await db.products.get(gas.id))?.name).toBe('Remoto');
    expect(await db.outbox.where('storeId').equals(store.id).count()).toBe(0);
  });

  it('lets a cashier sell and close the till, and blocks costs, reports and deletes', async () => {
    const { owner } = await setupStore(setupInput);
    const cashier = await addCashier(owner, { name: 'Luis', pin: '5678' });
    const unlocked = await unlockWithPin('5678');
    expect(unlocked?.role).toBe('cashier');

    const item = (await db.products.toArray()).find((product) => product.name === 'Huevo por unidad');
    expect(item).toBeTruthy();
    await openShift(cashier, 10_000);
    const sale = await checkout(cashier, {
      lines: [{ productId: item!.id, qty: 1 }],
      tenders: [{ method: 'efectivo', amount: item!.price, cashReceived: item!.price }],
    });
    expect(sale.sale.userId).toBe(cashier.id);
    expect((await db.products.get(item!.id))?.stock).toBe(item!.stock - 1);

    await expect(loadReport(cashier, 'day')).rejects.toThrow(/dueño/);
    await expect(deactivateProduct(cashier, item!.id)).rejects.toThrow(/dueño/);
    await expect(addManualMovement(cashier, 'retiro', 1000, 'Retiro del dueño')).rejects.toThrow(/dueño/);
    await expect(
      registerPurchase(cashier, {
        supplierName: 'Alguien',
        paidFromDrawer: false,
        lines: [{ productId: item!.id, qty: 1, unitCost: 100 }],
      }),
    ).rejects.toThrow(/dueño/);

    const customer = await createCustomer(cashier, {
      name: 'Pedro',
      phone: '3021112233',
      address: '',
      creditLimit: 10_000,
      consent: true,
    });
    await expect(
      checkout(cashier, {
        lines: [{ productId: item!.id, qty: 20 }],
        tenders: [{ method: 'fiado', amount: item!.price * 20 }],
        customerId: customer.id,
        allowOverLimit: true,
      }),
    ).rejects.toThrow(/dueño/);

    const closed = await closeShift(cashier, 10_000 + item!.price, '');
    expect(closed.difference).toBe(0);
    expect(cashier satisfies UserRecord).toBeTruthy();
  });
});
