import Dexie, { type EntityTable } from 'dexie';
import type {
  AbonoRecord,
  AuditRecord,
  CustomerRecord,
  MetaRecord,
  MovementRecord,
  OutboxRecord,
  PaymentRecord,
  ProductRecord,
  PurchaseLineRecord,
  PurchaseRecord,
  SaleLineRecord,
  SaleRecord,
  ShiftRecord,
  StockMoveRecord,
  StoreRecord,
  SupplierRecord,
  UsageRecord,
  UserRecord,
} from '../domain/types';

export class TiendaDB extends Dexie {
  stores!: EntityTable<StoreRecord, 'id'>;
  users!: EntityTable<UserRecord, 'id'>;
  products!: EntityTable<ProductRecord, 'id'>;
  customers!: EntityTable<CustomerRecord, 'id'>;
  sales!: EntityTable<SaleRecord, 'id'>;
  saleLines!: EntityTable<SaleLineRecord, 'id'>;
  payments!: EntityTable<PaymentRecord, 'id'>;
  abonos!: EntityTable<AbonoRecord, 'id'>;
  suppliers!: EntityTable<SupplierRecord, 'id'>;
  purchases!: EntityTable<PurchaseRecord, 'id'>;
  purchaseLines!: EntityTable<PurchaseLineRecord, 'id'>;
  shifts!: EntityTable<ShiftRecord, 'id'>;
  movements!: EntityTable<MovementRecord, 'id'>;
  stockMoves!: EntityTable<StockMoveRecord, 'id'>;
  audit!: EntityTable<AuditRecord, 'id'>;
  usage!: EntityTable<UsageRecord, 'id'>;
  outbox!: EntityTable<OutboxRecord, 'id'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor(name = 'mi-tienda') {
    super(name);
    this.version(1).stores({
      stores: 'id, storeId',
      users: 'id, storeId, role',
      products: 'id, storeId, barcode, category, favorite, active',
      customers: 'id, storeId, name',
      sales: 'id, storeId, customerId, shiftId, status, createdAt',
      saleLines: 'id, storeId, saleId, productId',
      payments: 'id, storeId, saleId, method',
      abonos: 'id, storeId, customerId, status, createdAt',
      suppliers: 'id, storeId, name',
      purchases: 'id, storeId, supplierId, createdAt',
      purchaseLines: 'id, storeId, purchaseId, productId',
      shifts: 'id, storeId, status, openedAt',
      movements: 'id, storeId, shiftId, type, createdAt',
      stockMoves: 'id, storeId, productId, createdAt',
      audit: 'id, storeId, createdAt, action',
      usage: 'id, storeId, createdAt, type',
      outbox: 'id, storeId, entity, entityId',
      meta: 'key',
    });
  }
}

export const db = new TiendaDB();
