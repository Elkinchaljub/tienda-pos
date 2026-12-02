import { db } from '../db/database';
import { drawerDifference, expectedDrawer, MAX_MONEY } from '../domain/money';
import { newId } from '../domain/pin';
import type { ManualMovementType, MovementRecord, ShiftRecord, UserRecord } from '../domain/types';
import { assertActive, assertOwner, blankSync, persist, writeAudit } from './common';
import { AppError } from './errors';

export async function currentShift(storeId: string): Promise<ShiftRecord | undefined> {
  const shifts = await db.shifts.where('storeId').equals(storeId).toArray();
  return shifts.find((shift) => shift.status === 'open');
}

export async function listShifts(storeId: string): Promise<ShiftRecord[]> {
  const shifts = await db.shifts.where('storeId').equals(storeId).toArray();
  return shifts.sort((a, b) => b.openedAt.localeCompare(a.openedAt));
}

export async function shiftMovements(shiftId: string): Promise<MovementRecord[]> {
  const movements = await db.movements.where('shiftId').equals(shiftId).toArray();
  return movements.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function addMovement(
  actor: UserRecord,
  shiftId: string,
  type: MovementRecord['type'],
  amount: number,
  note: string,
  refType: string | null,
  refId: string | null,
): Promise<void> {
  await persist(
    db.movements,
    'movements',
    {
      id: newId(),
      storeId: actor.storeId,
      shiftId,
      userId: actor.id,
      type,
      amount,
      note,
      refType,
      refId,
      ...blankSync(),
    },
    true,
  );
}

export async function openShift(actor: UserRecord, base: number): Promise<ShiftRecord> {
  assertActive(actor);
  if (!Number.isInteger(base) || base < 0 || base > MAX_MONEY) {
    throw new AppError('Escribe la base de la caja.', 'money');
  }
  if (await currentShift(actor.storeId)) throw new AppError('Ya hay una caja abierta.', 'shift');
  return db.transaction('rw', db.tables, async () => {
    const now = new Date().toISOString();
    const shift = await persist(
      db.shifts,
      'shifts',
      {
        id: newId(),
        storeId: actor.storeId,
        openedBy: actor.id,
        closedBy: null,
        openedAt: now,
        closedAt: null,
        openingBase: base,
        expectedCash: null,
        countedCash: null,
        difference: null,
        note: '',
        status: 'open',
        ...blankSync(),
      },
      true,
    );
    await addMovement(actor, shift.id, 'base', base, 'Base inicial', null, null);
    await writeAudit(actor, 'shift.open', 'shifts', shift.id, { base });
    return shift;
  });
}

export async function addManualMovement(
  actor: UserRecord,
  type: ManualMovementType,
  amount: number,
  note: string,
): Promise<void> {
  assertOwner(actor);
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_MONEY) {
    throw new AppError('Escribe un valor.', 'money');
  }
  const cleanNote = note.trim();
  if (cleanNote.length < 3) throw new AppError('Escribe para qué es.', 'note');
  const shift = await currentShift(actor.storeId);
  if (!shift) throw new AppError('Abre la caja antes de seguir.', 'shift');
  await db.transaction('rw', db.tables, async () => {
    await addMovement(actor, shift.id, type, -amount, cleanNote, null, null);
    await writeAudit(actor, 'movement.manual', 'movements', shift.id, {
      type,
      amount,
      note: cleanNote,
    });
  });
}

export async function closeShift(actor: UserRecord, counted: number, note: string): Promise<ShiftRecord> {
  assertActive(actor);
  if (!Number.isInteger(counted) || counted < 0 || counted > MAX_MONEY) {
    throw new AppError('Escribe cuánto hay en el cajón.', 'money');
  }
  const shift = await currentShift(actor.storeId);
  if (!shift) throw new AppError('No hay una caja abierta.', 'shift');
  const movements = await db.movements.where('shiftId').equals(shift.id).toArray();
  const expected = expectedDrawer(movements);
  const difference = drawerDifference(expected, counted);
  return db.transaction('rw', db.tables, async () => {
    const saved = await persist(
      db.shifts,
      'shifts',
      {
        ...shift,
        status: 'closed',
        closedBy: actor.id,
        closedAt: new Date().toISOString(),
        expectedCash: expected,
        countedCash: counted,
        difference,
        note: note.trim(),
      },
      false,
    );
    await writeAudit(actor, 'shift.close', 'shifts', shift.id, {
      expected,
      counted,
      difference,
    });
    return saved;
  });
}

export { addMovement };
