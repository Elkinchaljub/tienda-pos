import { db } from '../db/database';
import { newId } from '../domain/pin';
import { MAX_MONEY, roundQty } from '../domain/money';
import type { ProductRecord, StockReason, Unit, UserRecord } from '../domain/types';
import { assertOwner, blankSync, persist, writeAudit } from './common';
import { AppError } from './errors';

export interface ProductInput {
  id?: string;
  name: string;
  price: number;
  cost: number;
  barcode?: string;
  category: string;
  unit: Unit;
  allowsFraction: boolean;
  stock?: number;
  minStock: number;
  favorite: boolean;
  emoji: string;
  photo: string | null;
}

export async function listProducts(storeId: string): Promise<ProductRecord[]> {
  return db.products.where('storeId').equals(storeId).toArray();
}

export async function saveProduct(actor: UserRecord, input: ProductInput): Promise<ProductRecord> {
  assertOwner(actor);
  const name = input.name.trim();
  if (name.length < 2) throw new AppError('Escribe el nombre.', 'name');
  if (!Number.isInteger(input.price) || input.price <= 0 || input.price > MAX_MONEY) {
    throw new AppError('Escribe el precio de venta.', 'price');
  }
  if (!Number.isInteger(input.cost) || input.cost < 0 || input.cost > MAX_MONEY) {
    throw new AppError('El costo no es válido.', 'cost');
  }
  if (!Number.isInteger(input.minStock) || input.minStock < 0) {
    throw new AppError('El mínimo no es válido.', 'stock');
  }
  const category = input.category.trim() || 'Otros';
  const emoji = input.emoji.trim() || '📦';
  const existing = input.id ? await db.products.get(input.id) : undefined;
  if (input.id && (!existing || existing.storeId !== actor.storeId)) {
    throw new AppError('No encontré el producto.', 'product');
  }

  const barcode = (input.barcode ?? existing?.barcode ?? '').trim() || `INT${newId().slice(0, 8).toUpperCase()}`;
  const clash = await db.products.where('storeId').equals(actor.storeId).filter((product) => product.barcode === barcode).first();
  if (clash && clash.id !== existing?.id) throw new AppError('Ese código ya está en otro producto.', 'barcode');

  return db.transaction('rw', db.tables, async () => {
    if (existing) {
      const saved = await persist(
        db.products,
        'products',
        {
          ...existing,
          name,
          price: input.price,
          cost: input.cost,
          barcode,
          category,
          unit: input.unit,
          allowsFraction: input.allowsFraction,
          minStock: input.minStock,
          favorite: input.favorite,
          emoji,
          photo: input.photo,
        },
        false,
      );
      if (existing.price !== input.price || existing.cost !== input.cost || !existing.active) {
        await writeAudit(actor, 'product.update', 'products', saved.id, {
          name,
          price: input.price,
          cost: input.cost,
        });
      }
      return saved;
    }

    const stock = roundQty(input.stock ?? 0);
    if (stock < 0) throw new AppError('La cantidad inicial no puede ser negativa.', 'stock');
    const saved = await persist(
      db.products,
      'products',
      {
        id: newId(),
        storeId: actor.storeId,
        barcode,
        name,
        category,
        unit: input.unit,
        allowsFraction: input.allowsFraction,
        cost: input.cost,
        price: input.price,
        stock,
        minStock: input.minStock,
        favorite: input.favorite,
        emoji,
        photo: input.photo,
        active: true,
        ...blankSync(),
      },
      true,
    );
    if (stock > 0) {
      await persist(
        db.stockMoves,
        'stockMoves',
        {
          id: newId(),
          storeId: actor.storeId,
          productId: saved.id,
          userId: actor.id,
          qtyDelta: stock,
          stockAfter: stock,
          reason: 'conteo',
          note: 'Saldo inicial',
          refType: null,
          refId: null,
          ...blankSync(),
        },
        true,
      );
    }
    await writeAudit(actor, 'product.create', 'products', saved.id, { name, price: input.price });
    return saved;
  });
}

export async function deactivateProduct(actor: UserRecord, productId: string): Promise<void> {
  assertOwner(actor);
  const product = await db.products.get(productId);
  if (!product || product.storeId !== actor.storeId) throw new AppError('No encontré el producto.', 'product');
  await db.transaction('rw', db.tables, async () => {
    await persist(db.products, 'products', { ...product, active: false }, false);
    await writeAudit(actor, 'product.deactivate', 'products', product.id, { name: product.name });
  });
}

export async function adjustStock(
  actor: UserRecord,
  productId: string,
  counted: number,
  reason: Extract<StockReason, 'conteo' | 'perdida' | 'consumo_propio' | 'otro'>,
  note: string,
): Promise<ProductRecord> {
  assertOwner(actor);
  const cleanNote = note.trim();
  if (reason === 'otro' && cleanNote.length < 3) throw new AppError('Escribe el motivo.', 'note');
  const product = await db.products.get(productId);
  if (!product || product.storeId !== actor.storeId || !product.active) {
    throw new AppError('No encontré el producto.', 'product');
  }
  const target = roundQty(counted);
  if (target < 0) throw new AppError('La cantidad no puede quedar negativa.', 'stock');
  const delta = roundQty(target - product.stock);
  if (delta === 0) throw new AppError('La cantidad no cambió.', 'stock');

  return db.transaction('rw', db.tables, async () => {
    const saved = await persist(db.products, 'products', { ...product, stock: target }, false);
    await persist(
      db.stockMoves,
      'stockMoves',
      {
        id: newId(),
        storeId: actor.storeId,
        productId: product.id,
        userId: actor.id,
        qtyDelta: delta,
        stockAfter: target,
        reason,
        note: cleanNote,
        refType: null,
        refId: null,
        ...blankSync(),
      },
      true,
    );
    await writeAudit(actor, 'stock.adjust', 'products', product.id, {
      name: product.name,
      reason,
      note: cleanNote,
      from: product.stock,
      to: target,
    });
    return saved;
  });
}
