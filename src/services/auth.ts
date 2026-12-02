import { buildCatalog, CATALOG_SIZE } from '../db/seed';
import { db } from '../db/database';
import { POLICY_VERSION, type StoreRecord, type TaxRegime, type UserRecord } from '../domain/types';
import { hashPin, isValidPin, newId, newSalt, normalizeMobile, safeEqual } from '../domain/pin';
import { assertActive, assertOwner, blankSync, persist, writeAudit } from './common';
import { AppError } from './errors';

export interface SetupInput {
  storeName: string;
  ownerName: string;
  phone: string;
  address: string;
  lat: number | null;
  lng: number | null;
  taxRegime: TaxRegime;
  pin: string;
  consent: boolean;
}

export async function getStore(): Promise<StoreRecord | undefined> {
  return db.stores.toCollection().first();
}

export async function setupStore(input: SetupInput): Promise<{ store: StoreRecord; owner: UserRecord }> {
  const storeName = input.storeName.trim();
  const ownerName = input.ownerName.trim();
  if (storeName.length < 2) throw new AppError('Escribe el nombre de la tienda.', 'name');
  if (ownerName.length < 2) throw new AppError('Escribe tu nombre.', 'name');
  const phone = normalizeMobile(input.phone);
  if (!phone) throw new AppError('Escribe un celular de 10 dígitos.', 'phone');
  if (!isValidPin(input.pin)) throw new AppError('El PIN debe tener 4 números.', 'pin');
  if (!input.consent) throw new AppError('Falta la autorización de tratamiento de datos.', 'consent');
  if (input.lat != null && (input.lat < -90 || input.lat > 90)) throw new AppError('La ubicación no es válida.', 'gps');
  if (input.lng != null && (input.lng < -180 || input.lng > 180)) throw new AppError('La ubicación no es válida.', 'gps');

  const existing = await getStore();
  if (existing) throw new AppError('La tienda ya está creada en este celular.', 'setup');

  const salt = newSalt();
  const pinHash = await hashPin(input.pin, salt);
  const storeId = newId();
  const now = new Date().toISOString();

  return db.transaction('rw', db.tables, async () => {
    const store = await persist(
      db.stores,
      'stores',
      {
        id: storeId,
        storeId,
        name: storeName,
        ownerName,
        phone,
        address: input.address.trim(),
        lat: input.lat,
        lng: input.lng,
        taxRegime: input.taxRegime,
        consentAt: now,
        consentVersion: POLICY_VERSION,
        ...blankSync(),
      },
      true,
    );
    const owner = await persist(
      db.users,
      'users',
      {
        id: newId(),
        storeId,
        name: ownerName,
        phone,
        role: 'owner',
        pinSalt: salt,
        pinHash,
        authProvider: 'pin',
        active: true,
        ...blankSync(),
      },
      true,
    );
    for (const product of buildCatalog(storeId)) {
      await persist(db.products, 'products', product, true);
    }
    await persist(
      db.usage,
      'usage',
      {
        id: newId(),
        storeId,
        userId: owner.id,
        type: 'setup',
        ...blankSync(),
      },
      true,
    );
    await writeAudit(owner, 'store.setup', 'stores', storeId, {
      regime: input.taxRegime,
      products: CATALOG_SIZE,
      consentVersion: POLICY_VERSION,
    });
    return { store, owner };
  });
}

export async function listUsers(storeId: string): Promise<UserRecord[]> {
  const users = await db.users.where('storeId').equals(storeId).toArray();
  return users.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

async function pinTaken(storeId: string, pin: string, exceptUserId?: string): Promise<boolean> {
  const users = await db.users.where('storeId').equals(storeId).toArray();
  for (const user of users) {
    if (!user.active || user.id === exceptUserId) continue;
    const hash = await hashPin(pin, user.pinSalt);
    if (safeEqual(hash, user.pinHash)) return true;
  }
  return false;
}

export async function unlockWithPin(pin: string): Promise<UserRecord | null> {
  if (!isValidPin(pin)) return null;
  const users = (await db.users.toArray()).filter((user) => user.active);
  for (const user of users) {
    const hash = await hashPin(pin, user.pinSalt);
    if (safeEqual(hash, user.pinHash)) return user;
  }
  return null;
}

export async function addCashier(
  actor: UserRecord,
  input: { name: string; pin: string },
): Promise<UserRecord> {
  assertOwner(actor);
  const name = input.name.trim();
  if (name.length < 2) throw new AppError('Escribe el nombre del cajero.', 'name');
  if (!isValidPin(input.pin)) throw new AppError('El PIN debe tener 4 números.', 'pin');
  if (await pinTaken(actor.storeId, input.pin)) {
    throw new AppError('Ese PIN ya lo usa otra persona.', 'pin');
  }
  const salt = newSalt();
  const pinHash = await hashPin(input.pin, salt);
  return db.transaction('rw', db.tables, async () => {
    const cashier = await persist(
      db.users,
      'users',
      {
        id: newId(),
        storeId: actor.storeId,
        name,
        phone: '',
        role: 'cashier',
        pinSalt: salt,
        pinHash,
        authProvider: 'pin',
        active: true,
        ...blankSync(),
      },
      true,
    );
    await writeAudit(actor, 'user.create', 'users', cashier.id, { name, role: 'cashier' });
    return cashier;
  });
}

export async function deactivateUser(actor: UserRecord, userId: string): Promise<void> {
  assertOwner(actor);
  const user = await db.users.get(userId);
  if (!user || user.storeId !== actor.storeId) throw new AppError('No encontré a esa persona.', 'user');
  if (user.role === 'owner') throw new AppError('El dueño no se puede desactivar.', 'user');
  await db.transaction('rw', db.tables, async () => {
    await persist(db.users, 'users', { ...user, active: false }, false);
    await writeAudit(actor, 'user.deactivate', 'users', user.id, { name: user.name });
  });
}

export async function changePin(actor: UserRecord, currentPin: string, nextPin: string): Promise<void> {
  assertActive(actor);
  if (!isValidPin(nextPin)) throw new AppError('El PIN debe tener 4 números.', 'pin');
  const currentHash = await hashPin(currentPin, actor.pinSalt);
  if (!safeEqual(currentHash, actor.pinHash)) throw new AppError('El PIN actual no coincide.', 'pin');
  if (await pinTaken(actor.storeId, nextPin, actor.id)) {
    throw new AppError('Ese PIN ya lo usa otra persona.', 'pin');
  }
  const salt = newSalt();
  const pinHash = await hashPin(nextPin, salt);
  const fresh = await db.users.get(actor.id);
  if (!fresh) throw new AppError('No encontré al usuario.', 'user');
  await db.transaction('rw', db.tables, async () => {
    await persist(db.users, 'users', { ...fresh, pinSalt: salt, pinHash }, false);
    await writeAudit(actor, 'user.pin', 'users', actor.id, { name: actor.name });
  });
}

export async function resetCashierPin(actor: UserRecord, userId: string, nextPin: string): Promise<void> {
  assertOwner(actor);
  if (!isValidPin(nextPin)) throw new AppError('El PIN debe tener 4 números.', 'pin');
  const user = await db.users.get(userId);
  if (!user || user.storeId !== actor.storeId || user.role !== 'cashier') {
    throw new AppError('No encontré al cajero.', 'user');
  }
  if (await pinTaken(actor.storeId, nextPin, user.id)) {
    throw new AppError('Ese PIN ya lo usa otra persona.', 'pin');
  }
  const salt = newSalt();
  const pinHash = await hashPin(nextPin, salt);
  await db.transaction('rw', db.tables, async () => {
    await persist(db.users, 'users', { ...user, pinSalt: salt, pinHash, active: true }, false);
    await writeAudit(actor, 'user.pin', 'users', user.id, { name: user.name, reset: true });
  });
}

export async function updateStore(
  actor: UserRecord,
  patch: Partial<Pick<StoreRecord, 'name' | 'address' | 'phone' | 'taxRegime' | 'lat' | 'lng'>>,
): Promise<StoreRecord> {
  assertOwner(actor);
  const store = await db.stores.get(actor.storeId);
  if (!store) throw new AppError('No encontré la tienda.', 'store');
  const next: StoreRecord = { ...store };
  if (patch.name != null) {
    const name = patch.name.trim();
    if (name.length < 2) throw new AppError('Escribe el nombre de la tienda.', 'name');
    next.name = name;
  }
  if (patch.address != null) next.address = patch.address.trim();
  if (patch.phone != null) {
    const phone = normalizeMobile(patch.phone);
    if (!phone) throw new AppError('Escribe un celular de 10 dígitos.', 'phone');
    next.phone = phone;
  }
  if (patch.taxRegime != null) next.taxRegime = patch.taxRegime;
  if (patch.lat !== undefined) next.lat = patch.lat;
  if (patch.lng !== undefined) next.lng = patch.lng;
  return db.transaction('rw', db.tables, async () => {
    const saved = await persist(db.stores, 'stores', next, false);
    await writeAudit(actor, 'store.update', 'stores', store.id, {
      regime: saved.taxRegime,
    });
    return saved;
  });
}
