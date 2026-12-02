import type { TiendaDB } from '../db/database';
import { SYNC_TABLES, type OutboxRecord, type SyncEntity, type SyncStatus } from '../domain/types';

/**
 * Change tracking for a later Supabase (Postgres) sync.
 *
 * Every business row carries `version`, `updatedAt` and `syncStatus`.
 * Writes also upsert one outbox row per record (`entity:id`), so editing
 * the same product twice does not queue two copies. Financial records are
 * never deleted: a void is an update with status `voided`.
 *
 * Push is an idempotent upsert on the client UUID. Pull applies a remote
 * row only when this device has no pending edit and the remote version
 * is newer. Pending local edits win until they are acknowledged.
 *
 * This version ships LocalTransport, which keeps the queue on the device.
 * SupabaseTransport is selected when VITE_SUPABASE_URL and
 * VITE_SUPABASE_ANON_KEY exist, and it fails clearly until the backend
 * mapping is implemented. No credentials are required to run the app.
 */

export interface PushResult {
  accepted: string[];
}

export interface PullChange {
  entity: SyncEntity;
  record: { id: string; version: number; syncStatus?: SyncStatus } & Record<string, unknown>;
}

export interface PullResult {
  cursor: string;
  upserts: PullChange[];
}

export interface SyncTransport {
  readonly id: 'local' | 'supabase';
  push(changes: OutboxRecord[]): Promise<PushResult>;
  pull(cursor: string | null): Promise<PullResult>;
}

export class LocalTransport implements SyncTransport {
  readonly id = 'local' as const;

  async push(): Promise<PushResult> {
    return { accepted: [] };
  }

  async pull(cursor: string | null): Promise<PullResult> {
    return { cursor: cursor ?? '', upserts: [] };
  }
}

export class SupabaseTransport implements SyncTransport {
  readonly id = 'supabase' as const;

  constructor(private readonly options: { url: string; anonKey: string }) {}

  async push(): Promise<PushResult> {
    throw new Error(
      `Supabase (${this.options.url}) está configurado, pero el envío todavía no está implementado. Los cambios siguen guardados en este celular.`,
    );
  }

  async pull(): Promise<PullResult> {
    throw new Error(
      'Supabase está configurado, pero la descarga todavía no está implementada.',
    );
  }
}

export function createTransport(env: { url?: string; anonKey?: string }): SyncTransport {
  if (env.url && env.anonKey) return new SupabaseTransport({ url: env.url, anonKey: env.anonKey });
  return new LocalTransport();
}

export async function applyPulled(
  database: TiendaDB,
  change: PullChange,
): Promise<'applied' | 'kept-local'> {
  if (!SYNC_TABLES.includes(change.entity)) {
    throw new Error(`Entidad desconocida: ${change.entity}`);
  }
  const table = database.table(change.entity);
  const local = (await table.get(change.record.id)) as { version?: number; syncStatus?: SyncStatus } | undefined;
  if (local?.syncStatus === 'pending') return 'kept-local';
  if (local && (local.version ?? 0) > change.record.version) return 'kept-local';
  await table.put({ ...change.record, syncStatus: 'synced' });
  return 'applied';
}

export class SyncEngine {
  constructor(
    private readonly database: TiendaDB,
    private readonly transport: SyncTransport,
  ) {}

  async flush(storeId: string): Promise<{ pushed: number }> {
    const pending = await this.database.outbox.where('storeId').equals(storeId).toArray();
    if (pending.length === 0) return { pushed: 0 };
    const result = await this.transport.push(pending);
    if (result.accepted.length === 0) return { pushed: 0 };

    const accepted = new Set(result.accepted);
    let pushed = 0;
    await this.database.transaction('rw', this.database.tables, async () => {
      for (const original of pending) {
        if (!accepted.has(original.id)) continue;
        const latest = await this.database.outbox.get(original.id);
        const latestVersion = (latest?.payload as { version?: number } | undefined)?.version;
        const originalVersion = (original.payload as { version?: number }).version;
        if (!latest || latest.createdAt !== original.createdAt || latestVersion !== originalVersion) {
          continue;
        }
        await this.database.outbox.delete(original.id);
        const table = this.database.table(latest.entity);
        const current = (await table.get(latest.entityId)) as { version?: number; syncStatus?: SyncStatus } | undefined;
        if (current && current.version === originalVersion) {
          await table.put({ ...current, syncStatus: 'synced' });
        }
        pushed += 1;
      }
    });
    return { pushed };
  }

  async pull(storeId: string): Promise<number> {
    const key = `sync-cursor:${storeId}`;
    const meta = await this.database.meta.get(key);
    const result = await this.transport.pull(meta?.value ?? null);
    let applied = 0;
    for (const change of result.upserts) {
      const outcome = await applyPulled(this.database, change);
      if (outcome === 'applied') applied += 1;
    }
    await this.database.meta.put({ key, value: result.cursor });
    return applied;
  }
}
