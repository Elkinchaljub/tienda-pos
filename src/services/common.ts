import { db } from '../db/database';
import { newId } from '../domain/pin';
import type { SyncEntity, SyncFields, UserRecord } from '../domain/types';
import { AppError } from './errors';

export function blankSync(): SyncFields {
  return {
    createdAt: '',
    updatedAt: '',
    version: 0,
    syncStatus: 'pending',
  };
}

export function touch<T extends SyncFields>(row: T, isNew: boolean): T {
  const now = new Date().toISOString();
  return {
    ...row,
    createdAt: isNew ? now : row.createdAt,
    updatedAt: now,
    version: isNew ? 1 : row.version + 1,
    syncStatus: 'pending',
  };
}

export async function persist<const T extends SyncFields & { id: string; storeId: string }>(
  table: { put: (item: any, key?: any) => Promise<any> },
  entity: SyncEntity,
  row: T,
  isNew: boolean,
): Promise<T> {
  const saved = touch(row, isNew);
  await table.put(saved);
  await db.outbox.put({
    id: `${entity}:${saved.id}`,
    storeId: saved.storeId,
    entity,
    entityId: saved.id,
    op: 'upsert',
    payload: saved as unknown as Record<string, unknown>,
    createdAt: saved.updatedAt,
    attempts: 0,
  });
  return saved;
}

export function assertActive(user: UserRecord): void {
  if (!user.active) throw new AppError('Este usuario está desactivado.', 'auth');
}

export function assertOwner(user: UserRecord): void {
  assertActive(user);
  if (user.role !== 'owner') throw new AppError('Solo el dueño puede hacer esto.', 'forbidden');
}

export async function writeAudit(
  actor: UserRecord,
  action: string,
  entity: string,
  entityId: string,
  detail: Record<string, string | number | boolean | null>,
): Promise<void> {
  await persist(
    db.audit,
    'audit',
    {
      id: newId(),
      storeId: actor.storeId,
      userId: actor.id,
      action,
      entity,
      entityId,
      detail,
      ...blankSync(),
    },
    true,
  );
}

export async function nextTicket(storeId: string): Promise<number> {
  const key = `ticket:${storeId}`;
  const current = await db.meta.get(key);
  const number = Number(current?.value ?? '0') + 1;
  await db.meta.put({ key, value: String(number) });
  return number;
}
