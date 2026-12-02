import { db } from '../db/database';
import { abonoResult, MAX_MONEY } from '../domain/money';
import { newId, normalizeMobile } from '../domain/pin';
import { POLICY_VERSION, type AbonoRecord, type CustomerRecord, type PaymentMethod, type UserRecord } from '../domain/types';
import { assertActive, assertOwner, blankSync, persist, writeAudit } from './common';
import { AppError } from './errors';
import { addMovement, currentShift } from './caja';

export async function listCustomers(storeId: string): Promise<CustomerRecord[]> {
  const customers = await db.customers.where('storeId').equals(storeId).toArray();
  return customers.sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name, 'es'));
}

export async function createCustomer(
  actor: UserRecord,
  input: { name: string; phone: string; address: string; creditLimit: number; consent: boolean },
): Promise<CustomerRecord> {
  assertActive(actor);
  const name = input.name.trim();
  if (name.length < 2) throw new AppError('Escribe el nombre del cliente.', 'name');
  const phone = normalizeMobile(input.phone);
  if (!phone) throw new AppError('Escribe un celular de 10 dígitos.', 'phone');
  if (!input.consent) throw new AppError('Pide la autorización de datos del cliente.', 'consent');
  if (!Number.isInteger(input.creditLimit) || input.creditLimit <= 0 || input.creditLimit > MAX_MONEY) {
    throw new AppError('Escribe el cupo.', 'limit');
  }
  return db.transaction('rw', db.tables, async () => {
    const customer = await persist(
      db.customers,
      'customers',
      {
        id: newId(),
        storeId: actor.storeId,
        name,
        phone,
        address: input.address.trim(),
        creditLimit: input.creditLimit,
        balance: 0,
        consentAt: new Date().toISOString(),
        consentVersion: POLICY_VERSION,
        active: true,
        ...blankSync(),
      },
      true,
    );
    await writeAudit(actor, 'customer.create', 'customers', customer.id, { name, limit: input.creditLimit });
    return customer;
  });
}

export async function updateCustomer(
  actor: UserRecord,
  customerId: string,
  patch: Partial<Pick<CustomerRecord, 'name' | 'phone' | 'address' | 'creditLimit' | 'active'>>,
): Promise<CustomerRecord> {
  assertOwner(actor);
  const customer = await db.customers.get(customerId);
  if (!customer || customer.storeId !== actor.storeId) throw new AppError('No encontré al cliente.', 'fiado');
  const next: CustomerRecord = { ...customer };
  if (patch.name != null) {
    const name = patch.name.trim();
    if (name.length < 2) throw new AppError('Escribe el nombre del cliente.', 'name');
    next.name = name;
  }
  if (patch.phone != null) {
    const phone = normalizeMobile(patch.phone);
    if (!phone) throw new AppError('Escribe un celular de 10 dígitos.', 'phone');
    next.phone = phone;
  }
  if (patch.address != null) next.address = patch.address.trim();
  if (patch.creditLimit != null) {
    if (!Number.isInteger(patch.creditLimit) || patch.creditLimit <= 0) {
      throw new AppError('Escribe el cupo.', 'limit');
    }
    next.creditLimit = patch.creditLimit;
  }
  if (patch.active === false && customer.balance > 0) {
    throw new AppError('Todavía te debe. No lo archives.', 'fiado');
  }
  if (patch.active != null) next.active = patch.active;
  return db.transaction('rw', db.tables, async () => {
    const saved = await persist(db.customers, 'customers', next, false);
    await writeAudit(actor, 'customer.update', 'customers', customer.id, {
      name: saved.name,
      limit: saved.creditLimit,
      active: saved.active,
    });
    return saved;
  });
}

export async function registerAbono(
  actor: UserRecord,
  input: { customerId: string; amount: number; method: Exclude<PaymentMethod, 'fiado'> },
): Promise<AbonoRecord> {
  assertActive(actor);
  return db.transaction('rw', db.tables, async () => {
    const shift = await currentShift(actor.storeId);
    if (!shift) throw new AppError('Abre la caja para registrar el abono.', 'shift');
    const customer = await db.customers.get(input.customerId);
    if (!customer || customer.storeId !== actor.storeId || !customer.active) {
      throw new AppError('No encontré al cliente.', 'fiado');
    }
    const result = abonoResult(customer.balance, input.amount);
    if (!result.ok) throw new AppError(result.reason, 'abono');
    const abono = await persist(
      db.abonos,
      'abonos',
      {
        id: newId(),
        storeId: actor.storeId,
        customerId: customer.id,
        userId: actor.id,
        shiftId: shift.id,
        method: input.method,
        amount: input.amount,
        status: 'completed',
        voidReason: null,
        voidedBy: null,
        voidedAt: null,
        ...blankSync(),
      },
      true,
    );
    await persist(db.customers, 'customers', { ...customer, balance: result.balance }, false);
    if (input.method === 'efectivo') {
      await addMovement(actor, shift.id, 'abono_efectivo', input.amount, `Abono ${customer.name}`, 'abono', abono.id);
    }
    return abono;
  });
}

export async function voidAbono(actor: UserRecord, abonoId: string, reason: string): Promise<void> {
  assertActive(actor);
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) throw new AppError('Escribe el motivo.', 'note');
  await db.transaction('rw', db.tables, async () => {
    const abono = await db.abonos.get(abonoId);
    if (!abono || abono.storeId !== actor.storeId) throw new AppError('No encontré el abono.', 'abono');
    if (abono.status !== 'completed') throw new AppError('Ese abono ya está anulado.', 'void');
    const customer = await db.customers.get(abono.customerId);
    if (!customer) throw new AppError('No encontré al cliente.', 'fiado');
    if (abono.method === 'efectivo') {
      const shift = await currentShift(actor.storeId);
      if (!shift) throw new AppError('Abre la caja para devolver el efectivo.', 'shift');
      await addMovement(actor, shift.id, 'anulacion_abono', -abono.amount, cleanReason, 'abono', abono.id);
    }
    await persist(
      db.abonos,
      'abonos',
      {
        ...abono,
        status: 'voided',
        voidReason: cleanReason,
        voidedBy: actor.id,
        voidedAt: new Date().toISOString(),
      },
      false,
    );
    await persist(db.customers, 'customers', { ...customer, balance: customer.balance + abono.amount }, false);
    await writeAudit(actor, 'abono.void', 'abonos', abono.id, {
      reason: cleanReason,
      amount: abono.amount,
      customer: customer.name,
    });
  });
}

export async function customerActivity(customerId: string): Promise<{
  sales: { id: string; number: number; total: number; fiado: number; status: string; createdAt: string }[];
  abonos: AbonoRecord[];
}> {
  const sales = await db.sales.where('customerId').equals(customerId).toArray();
  const detailed = [];
  for (const sale of sales) {
    const payments = await db.payments.where('saleId').equals(sale.id).toArray();
    const fiado = payments.filter((payment) => payment.method === 'fiado').reduce((sum, payment) => sum + payment.amount, 0);
    detailed.push({
      id: sale.id,
      number: sale.number,
      total: sale.total,
      fiado,
      status: sale.status,
      createdAt: sale.createdAt,
    });
  }
  detailed.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const abonos = await db.abonos.where('customerId').equals(customerId).toArray();
  abonos.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { sales: detailed, abonos };
}
