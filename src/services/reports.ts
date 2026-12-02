import { db } from '../db/database';
import { rangeFor, type ReportPreset } from '../domain/dates';
import { buildReport, type Report } from '../domain/report';
import { newId } from '../domain/pin';
import type { AuditRecord, UserRecord } from '../domain/types';
import { assertOwner, blankSync, persist } from './common';

let lastSessionAt = 0;

export async function loadReport(actor: UserRecord, preset: ReportPreset, now = new Date()): Promise<Report> {
  assertOwner(actor);
  const { start, end } = rangeFor(preset, now);
  const storeId = actor.storeId;
  const [sales, lines, payments, products, movements, abonos, purchases, customers] = await Promise.all([
    db.sales.where('storeId').equals(storeId).toArray(),
    db.saleLines.where('storeId').equals(storeId).toArray(),
    db.payments.where('storeId').equals(storeId).toArray(),
    db.products.where('storeId').equals(storeId).toArray(),
    db.movements.where('storeId').equals(storeId).toArray(),
    db.abonos.where('storeId').equals(storeId).toArray(),
    db.purchases.where('storeId').equals(storeId).toArray(),
    db.customers.where('storeId').equals(storeId).toArray(),
  ]);
  const cartera = customers.filter((customer) => customer.active).reduce((sum, customer) => sum + customer.balance, 0);
  return buildReport({
    preset,
    start,
    end,
    sales,
    lines,
    payments,
    products,
    movements,
    abonos,
    purchases,
    cartera,
  });
}

export async function listAudit(actor: UserRecord): Promise<AuditRecord[]> {
  assertOwner(actor);
  const rows = await db.audit.where('storeId').equals(actor.storeId).toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200);
}

export async function pendingSyncCount(storeId: string): Promise<number> {
  return db.outbox.where('storeId').equals(storeId).count();
}

export async function recordUsage(user: UserRecord, type: 'session' | 'heartbeat'): Promise<void> {
  if (type === 'session') {
    const now = Date.now();
    if (now - lastSessionAt < 5000) return;
    lastSessionAt = now;
  }
  await db.transaction('rw', db.tables, async () => {
    await persist(
      db.usage,
      'usage',
      {
        id: newId(),
        storeId: user.storeId,
        userId: user.id,
        type,
        ...blankSync(),
      },
      true,
    );
  });
}
