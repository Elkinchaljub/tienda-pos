import { db } from '../db/database';
import { buildCostAlert, lineCogs, MAX_MONEY, roundQty } from '../domain/money';
import { normalize } from '../domain/search';
import { newId, normalizeMobile } from '../domain/pin';
import type { CostAlert, PurchaseRecord, SupplierRecord, UserRecord } from '../domain/types';
import { assertOwner, blankSync, persist, writeAudit } from './common';
import { AppError } from './errors';
import { addMovement, currentShift } from './caja';

export interface PurchaseLineInput {
  productId: string;
  qty: number;
  unitCost: number;
}

export async function listSuppliers(storeId: string): Promise<SupplierRecord[]> {
  const suppliers = await db.suppliers.where('storeId').equals(storeId).toArray();
  return suppliers.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export async function listPurchases(storeId: string): Promise<PurchaseRecord[]> {
  const purchases = await db.purchases.where('storeId').equals(storeId).toArray();
  return purchases.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40);
}

export async function registerPurchase(
  actor: UserRecord,
  input: {
    supplierName: string;
    supplierPhone?: string;
    paidFromDrawer: boolean;
    lines: PurchaseLineInput[];
  },
): Promise<{ purchase: PurchaseRecord; alerts: CostAlert[] }> {
  assertOwner(actor);
  const supplierName = input.supplierName.trim();
  if (supplierName.length < 2) throw new AppError('Escribe el proveedor.', 'name');
  if (input.lines.length === 0) throw new AppError('Agrega un producto a la compra.', 'purchase');
  const phone = input.supplierPhone?.trim() ? normalizeMobile(input.supplierPhone) : '';
  if (input.supplierPhone?.trim() && !phone) throw new AppError('El celular del proveedor no es válido.', 'phone');

  return db.transaction('rw', db.tables, async () => {
    const shift = input.paidFromDrawer ? await currentShift(actor.storeId) : undefined;
    if (input.paidFromDrawer && !shift) {
      throw new AppError('Abre la caja para pagar en efectivo. Si ya la pagaste, desmarca esa opción.', 'shift');
    }

    const suppliers = await db.suppliers.where('storeId').equals(actor.storeId).toArray();
    let supplier = suppliers.find((item) => normalize(item.name) === normalize(supplierName));
    if (!supplier) {
      supplier = await persist(
        db.suppliers,
        'suppliers',
        {
          id: newId(),
          storeId: actor.storeId,
          name: supplierName,
          phone: phone || '',
          visitDays: '',
          ...blankSync(),
        },
        true,
      );
    } else if (phone && phone !== supplier.phone) {
      supplier = await persist(db.suppliers, 'suppliers', { ...supplier, phone }, false);
    }

    const qtyByProduct = new Map<string, { qty: number; unitCost: number }>();
    for (const line of input.lines) {
      if (!(line.qty > 0) || line.qty > 9999) throw new AppError('La cantidad no es válida.', 'qty');
      if (!Number.isInteger(line.unitCost) || line.unitCost < 0 || line.unitCost > MAX_MONEY) {
        throw new AppError('El costo no es válido.', 'cost');
      }
      const current = qtyByProduct.get(line.productId);
      qtyByProduct.set(line.productId, {
        qty: roundQty((current?.qty ?? 0) + line.qty),
        unitCost: line.unitCost,
      });
    }

    const purchaseId = newId();
    let total = 0;
    const alerts: CostAlert[] = [];
    for (const [productId, line] of qtyByProduct) {
      const product = await db.products.get(productId);
      if (!product || product.storeId !== actor.storeId || !product.active) {
        throw new AppError('Hay un producto que ya no está.', 'product');
      }
      const lineTotal = lineCogs(line.qty, line.unitCost);
      total += lineTotal;
      const previousCost = product.cost;
      const nextCost = line.unitCost > 0 ? line.unitCost : product.cost;
      const stockAfter = roundQty(product.stock + line.qty);
      await persist(
        db.purchaseLines,
        'purchaseLines',
        {
          id: newId(),
          storeId: actor.storeId,
          purchaseId,
          productId,
          name: product.name,
          qty: line.qty,
          unitCost: line.unitCost,
          previousCost,
          previousPrice: product.price,
          ...blankSync(),
        },
        true,
      );
      await persist(db.products, 'products', { ...product, cost: nextCost, stock: stockAfter }, false);
      await persist(
        db.stockMoves,
        'stockMoves',
        {
          id: newId(),
          storeId: actor.storeId,
          productId,
          userId: actor.id,
          qtyDelta: line.qty,
          stockAfter,
          reason: 'compra',
          note: supplierName,
          refType: 'purchase',
          refId: purchaseId,
          ...blankSync(),
        },
        true,
      );
      const alert = buildCostAlert({
        productId,
        productName: product.name,
        previousCost,
        newCost: line.unitCost,
        price: product.price,
      });
      if (alert) alerts.push(alert);
    }

    const purchase = await persist(
      db.purchases,
      'purchases',
      {
        id: purchaseId,
        storeId: actor.storeId,
        supplierId: supplier.id,
        userId: actor.id,
        total,
        paidFromDrawer: Boolean(shift),
        shiftId: shift?.id ?? null,
        ...blankSync(),
      },
      true,
    );
    if (shift) {
      await addMovement(actor, shift.id, 'compra_efectivo', -total, `Compra ${supplierName}`, 'purchase', purchase.id);
    }
    await writeAudit(actor, 'purchase.create', 'purchases', purchase.id, {
      supplier: supplierName,
      total,
      alerts: alerts.length,
    });
    return { purchase, alerts };
  });
}

export async function applySuggestedPrice(actor: UserRecord, productId: string, price: number): Promise<void> {
  assertOwner(actor);
  if (!Number.isInteger(price) || price <= 0 || price > MAX_MONEY) {
    throw new AppError('El precio sugerido no es válido.', 'price');
  }
  const product = await db.products.get(productId);
  if (!product || product.storeId !== actor.storeId) throw new AppError('No encontré el producto.', 'product');
  await db.transaction('rw', db.tables, async () => {
    await persist(db.products, 'products', { ...product, price }, false);
    await writeAudit(actor, 'product.price', 'products', product.id, {
      name: product.name,
      from: product.price,
      to: price,
    });
  });
}
