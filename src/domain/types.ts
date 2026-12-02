/** Policy text version stored with every Habeas Data consent. */
export const POLICY_VERSION = 'borrador-2026-12-02';

export const SYNC_TABLES = [
  'stores',
  'users',
  'products',
  'customers',
  'sales',
  'saleLines',
  'payments',
  'abonos',
  'suppliers',
  'purchases',
  'purchaseLines',
  'shifts',
  'movements',
  'stockMoves',
  'audit',
  'usage',
] as const;

export type SyncEntity = (typeof SYNC_TABLES)[number];

export type SyncStatus = 'pending' | 'synced';

export interface SyncFields {
  createdAt: string;
  updatedAt: string;
  version: number;
  syncStatus: SyncStatus;
}

export type Role = 'owner' | 'cashier';
export type AuthProvider = 'pin';
export type TaxRegime = 'no_responsable_iva' | 'responsable_iva' | 'regimen_simple';
export type PaymentMethod = 'efectivo' | 'nequi' | 'daviplata' | 'transferencia' | 'fiado';
export type Unit = 'und' | 'lb' | 'kg';
export type SaleStatus = 'completed' | 'voided';

export type MovementType =
  | 'base'
  | 'venta_efectivo'
  | 'abono_efectivo'
  | 'gasto_negocio'
  | 'gasto_personal'
  | 'retiro'
  | 'compra_efectivo'
  | 'anulacion_venta'
  | 'anulacion_abono';

export type StockReason =
  | 'venta'
  | 'anulacion'
  | 'compra'
  | 'conteo'
  | 'perdida'
  | 'consumo_propio'
  | 'otro';

export type ManualMovementType = 'gasto_negocio' | 'gasto_personal' | 'retiro';

export interface StoreRecord extends SyncFields {
  id: string;
  storeId: string;
  name: string;
  ownerName: string;
  phone: string;
  address: string;
  lat: number | null;
  lng: number | null;
  taxRegime: TaxRegime;
  consentAt: string;
  consentVersion: string;
}

export interface UserRecord extends SyncFields {
  id: string;
  storeId: string;
  name: string;
  phone: string;
  role: Role;
  pinSalt: string;
  pinHash: string;
  authProvider: AuthProvider;
  active: boolean;
}

export interface ProductRecord extends SyncFields {
  id: string;
  storeId: string;
  barcode: string;
  name: string;
  category: string;
  unit: Unit;
  allowsFraction: boolean;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  favorite: boolean;
  emoji: string;
  photo: string | null;
  active: boolean;
}

export interface CustomerRecord extends SyncFields {
  id: string;
  storeId: string;
  name: string;
  phone: string;
  address: string;
  creditLimit: number;
  balance: number;
  consentAt: string;
  consentVersion: string;
  active: boolean;
}

export interface SaleRecord extends SyncFields {
  id: string;
  storeId: string;
  number: number;
  userId: string;
  customerId: string | null;
  shiftId: string;
  status: SaleStatus;
  total: number;
  changeGiven: number;
  overLimit: boolean;
  voidReason: string | null;
  voidedBy: string | null;
  voidedAt: string | null;
}

export interface SaleLineRecord extends SyncFields {
  id: string;
  storeId: string;
  saleId: string;
  productId: string;
  name: string;
  unit: Unit;
  qty: number;
  price: number;
  cost: number;
  revenue: number;
  cogs: number;
}

export interface PaymentRecord extends SyncFields {
  id: string;
  storeId: string;
  saleId: string;
  method: PaymentMethod;
  amount: number;
  cashReceived: number | null;
}

export interface AbonoRecord extends SyncFields {
  id: string;
  storeId: string;
  customerId: string;
  userId: string;
  shiftId: string | null;
  method: Exclude<PaymentMethod, 'fiado'>;
  amount: number;
  status: SaleStatus;
  voidReason: string | null;
  voidedBy: string | null;
  voidedAt: string | null;
}

export interface SupplierRecord extends SyncFields {
  id: string;
  storeId: string;
  name: string;
  phone: string;
  /** Reserved for the phase-2 visit calendar. Empty in the MVP. */
  visitDays: string;
}

export interface PurchaseRecord extends SyncFields {
  id: string;
  storeId: string;
  supplierId: string;
  userId: string;
  total: number;
  paidFromDrawer: boolean;
  shiftId: string | null;
}

export interface PurchaseLineRecord extends SyncFields {
  id: string;
  storeId: string;
  purchaseId: string;
  productId: string;
  name: string;
  qty: number;
  unitCost: number;
  previousCost: number;
  previousPrice: number;
}

export interface ShiftRecord extends SyncFields {
  id: string;
  storeId: string;
  openedBy: string;
  closedBy: string | null;
  openedAt: string;
  closedAt: string | null;
  openingBase: number;
  expectedCash: number | null;
  countedCash: number | null;
  difference: number | null;
  note: string;
  status: 'open' | 'closed';
}

export interface MovementRecord extends SyncFields {
  id: string;
  storeId: string;
  shiftId: string;
  userId: string;
  type: MovementType;
  /** Signed pesos: money in is positive, money out is negative. */
  amount: number;
  note: string;
  refType: string | null;
  refId: string | null;
}

export interface StockMoveRecord extends SyncFields {
  id: string;
  storeId: string;
  productId: string;
  userId: string;
  qtyDelta: number;
  stockAfter: number;
  reason: StockReason;
  note: string;
  refType: string | null;
  refId: string | null;
}

export interface AuditRecord extends SyncFields {
  id: string;
  storeId: string;
  userId: string;
  action: string;
  entity: string;
  entityId: string;
  detail: Record<string, string | number | boolean | null>;
}

export interface UsageRecord extends SyncFields {
  id: string;
  storeId: string;
  userId: string | null;
  type: 'setup' | 'session' | 'heartbeat';
}

export interface OutboxRecord {
  id: string;
  storeId: string;
  entity: SyncEntity;
  entityId: string;
  op: 'upsert';
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
}

export interface MetaRecord {
  key: string;
  value: string;
}

export interface CostAlert {
  productId: string;
  productName: string;
  previousCost: number;
  newCost: number;
  previousPrice: number;
  increasePct: number;
  previousMarginPct: number | null;
  newMarginPct: number | null;
  suggestedPrice: number | null;
}
