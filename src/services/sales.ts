import { db } from '../db/database';
import {
  canChargeFiado,
  changeDue,
  creditRoom,
  formatCOP,
  lineCogs,
  lineRevenue,
  MAX_MONEY,
  roundQty,
  saleTotal,
} from '../domain/money';
import { newId } from '../domain/pin';
import type { CustomerRecord, PaymentMethod, PaymentRecord, SaleLineRecord, SaleRecord, UserRecord } from '../domain/types';
import { assertActive, blankSync, nextTicket, persist, writeAudit } from './common';
import { AppError } from './errors';
import { addMovement, currentShift } from './caja';

const METHODS: PaymentMethod[] = ['efectivo', 'nequi', 'daviplata', 'transferencia', 'fiado'];

export interface CheckoutTender {
  method: PaymentMethod;
  amount: number;
  cashReceived?: number;
}

export interface CheckoutInput {
  lines: { productId: string; qty: number }[];
  tenders: CheckoutTender[];
  customerId?: string | null;
  allowOverLimit?: boolean;
}

export interface CheckoutResult {
  sale: SaleRecord;
  lines: SaleLineRecord[];
  payments: PaymentRecord[];
  change: number;
}

export async function checkout(actor: UserRecord, input: CheckoutInput): Promise<CheckoutResult> {
  assertActive(actor);
  if (input.lines.length === 0) throw new AppError('Agrega un producto.', 'cart');

  return db.transaction('rw', db.tables, async () => {
    const shift = await currentShift(actor.storeId);
    if (!shift) throw new AppError('Abre la caja antes de cobrar.', 'shift');

    const qtyByProduct = new Map<string, number>();
    for (const line of input.lines) {
      if (!(line.qty > 0) || line.qty > 9999) throw new AppError('La cantidad no es válida.', 'qty');
      qtyByProduct.set(line.productId, roundQty((qtyByProduct.get(line.productId) ?? 0) + line.qty));
    }

    const items: { productId: string; qty: number; name: string; unit: SaleLineRecord['unit']; price: number; cost: number; allowsFraction: boolean; stock: number }[] = [];
    for (const [productId, qty] of qtyByProduct) {
      const product = await db.products.get(productId);
      if (!product || product.storeId !== actor.storeId || !product.active) {
        throw new AppError('Hay un producto que ya no está.', 'product');
      }
      if (!product.allowsFraction && Math.abs(qty - Math.round(qty)) > 1e-6) {
        throw new AppError(`${product.name} no se vende por pedazos.`, 'qty');
      }
      items.push({
        productId,
        qty,
        name: product.name,
        unit: product.unit,
        price: product.price,
        cost: product.cost,
        allowsFraction: product.allowsFraction,
        stock: product.stock,
      });
    }

    const total = saleTotal(items.map((item) => ({ qty: item.qty, price: item.price })));
    if (total <= 0) throw new AppError('El total debe ser mayor que cero.', 'total');

    const seen = new Set<PaymentMethod>();
    for (const tender of input.tenders) {
      if (!METHODS.includes(tender.method)) throw new AppError('Medio de pago desconocido.', 'pay');
      if (seen.has(tender.method)) throw new AppError('Usa cada medio de pago una sola vez.', 'pay');
      seen.add(tender.method);
      if (!Number.isInteger(tender.amount) || tender.amount <= 0 || tender.amount > MAX_MONEY) {
        throw new AppError('El valor del pago no es válido.', 'pay');
      }
    }
    const paid = input.tenders.reduce((sum, tender) => sum + tender.amount, 0);
    if (paid !== total) throw new AppError('El pago no cuadra con el total.', 'pay');

    const efectivo = input.tenders.find((tender) => tender.method === 'efectivo');
    let change = 0;
    let cashReceived: number | null = null;
    if (efectivo) {
      cashReceived = efectivo.cashReceived ?? efectivo.amount;
      if (!Number.isInteger(cashReceived) || cashReceived < efectivo.amount) {
        throw new AppError('El efectivo no alcanza.', 'cash');
      }
      change = changeDue(efectivo.amount, cashReceived).change;
    }

    const fiadoAmount = input.tenders
      .filter((tender) => tender.method === 'fiado')
      .reduce((sum, tender) => sum + tender.amount, 0);
    let overLimit = false;
    let customer: CustomerRecord | undefined;
    if (fiadoAmount > 0) {
      if (!input.customerId) throw new AppError('Elige a quién le fías.', 'fiado');
      customer = await db.customers.get(input.customerId);
      if (!customer || customer.storeId !== actor.storeId || !customer.active) {
        throw new AppError('No encontré al cliente.', 'fiado');
      }
      if (!customer.consentAt) throw new AppError('Falta la autorización de datos del cliente.', 'consent');
      if (!canChargeFiado(customer.balance, customer.creditLimit, fiadoAmount)) {
        if (!input.allowOverLimit) {
          const room = creditRoom(customer.balance, customer.creditLimit);
          throw new AppError(
            room > 0 ? `Se pasa del cupo. Alcanza para ${formatCOP(room)}.` : 'Este cliente ya no tiene cupo.',
            'limit',
          );
        }
        if (actor.role !== 'owner') throw new AppError('Solo el dueño puede pasar el cupo.', 'forbidden');
        overLimit = true;
      }
    }

    const saleId = newId();
    const number = await nextTicket(actor.storeId);
    const lines: SaleLineRecord[] = [];
    for (const item of items) {
      const revenue = lineRevenue(item.qty, item.price);
      const cogs = lineCogs(item.qty, item.cost);
      const line = await persist(
        db.saleLines,
        'saleLines',
        {
          id: newId(),
          storeId: actor.storeId,
          saleId,
          productId: item.productId,
          name: item.name,
          unit: item.unit,
          qty: item.qty,
          price: item.price,
          cost: item.cost,
          revenue,
          cogs,
          ...blankSync(),
        },
        true,
      );
      lines.push(line);
      const stockAfter = roundQty(item.stock - item.qty);
      const product = await db.products.get(item.productId);
      if (!product) throw new AppError('No encontré el producto.', 'product');
      await persist(db.products, 'products', { ...product, stock: stockAfter }, false);
      await persist(
        db.stockMoves,
        'stockMoves',
        {
          id: newId(),
          storeId: actor.storeId,
          productId: item.productId,
          userId: actor.id,
          qtyDelta: roundQty(-item.qty),
          stockAfter,
          reason: 'venta',
          note: `Venta ${number}`,
          refType: 'sale',
          refId: saleId,
          ...blankSync(),
        },
        true,
      );
    }

    const payments: PaymentRecord[] = [];
    for (const tender of input.tenders) {
      const payment = await persist(
        db.payments,
        'payments',
        {
          id: newId(),
          storeId: actor.storeId,
          saleId,
          method: tender.method,
          amount: tender.amount,
          cashReceived: tender.method === 'efectivo' ? cashReceived : null,
          ...blankSync(),
        },
        true,
      );
      payments.push(payment);
    }

    if (efectivo) {
      await addMovement(actor, shift.id, 'venta_efectivo', efectivo.amount, `Venta ${number}`, 'sale', saleId);
    }
    if (customer && fiadoAmount > 0) {
      await persist(
        db.customers,
        'customers',
        { ...customer, balance: customer.balance + fiadoAmount },
        false,
      );
    }

    const sale = await persist(
      db.sales,
      'sales',
      {
        id: saleId,
        storeId: actor.storeId,
        number,
        userId: actor.id,
        customerId: fiadoAmount > 0 ? customer!.id : null,
        shiftId: shift.id,
        status: 'completed',
        total,
        changeGiven: change,
        overLimit,
        voidReason: null,
        voidedBy: null,
        voidedAt: null,
        ...blankSync(),
      },
      true,
    );

    if (overLimit && customer) {
      await writeAudit(actor, 'sale.over_limit', 'sales', sale.id, {
        customer: customer.name,
        total,
        balance: customer.balance + fiadoAmount,
      });
    }

    return { sale, lines, payments, change };
  });
}

export async function voidSale(actor: UserRecord, saleId: string, reason: string): Promise<SaleRecord> {
  assertActive(actor);
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) throw new AppError('Escribe el motivo.', 'note');

  return db.transaction('rw', db.tables, async () => {
    const sale = await db.sales.get(saleId);
    if (!sale || sale.storeId !== actor.storeId) throw new AppError('No encontré la venta.', 'sale');
    if (sale.status !== 'completed') throw new AppError('Esa venta ya está anulada.', 'void');

    const payments = await db.payments.where('saleId').equals(sale.id).toArray();
    const cash = payments.filter((payment) => payment.method === 'efectivo').reduce((sum, payment) => sum + payment.amount, 0);
    const fiado = payments.filter((payment) => payment.method === 'fiado').reduce((sum, payment) => sum + payment.amount, 0);
    const shift = cash > 0 ? await currentShift(actor.storeId) : undefined;
    if (cash > 0 && !shift) throw new AppError('Abre la caja para devolver el efectivo.', 'shift');

    if (fiado > 0 && sale.customerId) {
      const customer = await db.customers.get(sale.customerId);
      if (!customer) throw new AppError('No encontré al cliente.', 'fiado');
      if (customer.balance < fiado) {
        throw new AppError('Este fiado ya tiene abonos. Anula los abonos primero.', 'fiado');
      }
      await persist(db.customers, 'customers', { ...customer, balance: customer.balance - fiado }, false);
    }

    const lines = await db.saleLines.where('saleId').equals(sale.id).toArray();
    for (const line of lines) {
      const product = await db.products.get(line.productId);
      if (!product) continue;
      const stockAfter = roundQty(product.stock + line.qty);
      await persist(db.products, 'products', { ...product, stock: stockAfter }, false);
      await persist(
        db.stockMoves,
        'stockMoves',
        {
          id: newId(),
          storeId: actor.storeId,
          productId: product.id,
          userId: actor.id,
          qtyDelta: line.qty,
          stockAfter,
          reason: 'anulacion',
          note: cleanReason,
          refType: 'sale',
          refId: sale.id,
          ...blankSync(),
        },
        true,
      );
    }

    if (cash > 0 && shift) {
      await addMovement(actor, shift.id, 'anulacion_venta', -cash, cleanReason, 'sale', sale.id);
    }

    const saved = await persist(
      db.sales,
      'sales',
      {
        ...sale,
        status: 'voided',
        voidReason: cleanReason,
        voidedBy: actor.id,
        voidedAt: new Date().toISOString(),
      },
      false,
    );
    await writeAudit(actor, 'sale.void', 'sales', sale.id, {
      reason: cleanReason,
      total: sale.total,
      number: sale.number,
    });
    return saved;
  });
}

export async function listSales(storeId: string, limit = 50): Promise<SaleRecord[]> {
  const sales = await db.sales.where('storeId').equals(storeId).toArray();
  sales.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return sales.slice(0, limit);
}

export async function saleDetail(saleId: string): Promise<{
  sale: SaleRecord | undefined;
  lines: SaleLineRecord[];
  payments: PaymentRecord[];
}> {
  const sale = await db.sales.get(saleId);
  const lines = await db.saleLines.where('saleId').equals(saleId).toArray();
  const payments = await db.payments.where('saleId').equals(saleId).toArray();
  return { sale, lines, payments };
}
