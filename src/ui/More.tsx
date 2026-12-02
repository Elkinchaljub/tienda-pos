import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { formatWhen } from '../domain/dates';
import type { TaxRegime } from '../domain/types';
import { addCashier, changePin, deactivateUser, updateStore } from '../services/auth';
import { listAudit, pendingSyncCount } from '../services/reports';
import { SyncEngine, createTransport } from '../sync/sync';
import { Back, Button, Field, Forbidden, Notice, PinPad } from './components';
import { APP_VERSION, messageOf, regimeLabel, REGIMES } from './labels';
import { goBack, type Route } from './router';
import { useApp } from './state';

export function More({ go }: { go: (route: Route) => void }) {
  const { user, store, lock } = useApp();
  if (!user || !store) return null;
  const owner = user.role === 'owner';
  const items = [
    owner ? { route: { name: 'purchases' } as Route, icon: '📥', label: 'Compras', test: 'menu-purchases' } : null,
    owner ? { route: { name: 'reports' } as Route, icon: '📊', label: 'Reportes', test: 'menu-reports' } : null,
    { route: { name: 'settings' } as Route, icon: '⚙️', label: 'Ajustes', test: 'menu-settings' },
    owner ? { route: { name: 'audit' } as Route, icon: '📒', label: 'Bitácora', test: 'menu-audit' } : null,
    { route: { name: 'privacy' } as Route, icon: '🔒', label: 'Privacidad', test: 'menu-privacy' },
    { route: { name: 'terms' } as Route, icon: '📄', label: 'Términos', test: 'menu-terms' },
  ].filter((item): item is { route: Route; icon: string; label: string; test: string } => item !== null);

  return (
    <div className="stack">
      <div className="hero">
        <p className="muted">{owner ? 'Dueño' : 'Cajero'}</p>
        <h1>{store.name}</h1>
        <p className="muted">{regimeLabel(store.taxRegime)}</p>
      </div>
      {items.map((item) => (
        <button key={item.label} type="button" className="menu-card" data-testid={item.test} onClick={() => go(item.route)}>
          <span>{item.icon}</span>
          {item.label}
        </button>
      ))}
      <Button variant="ghost" testId="lock" onClick={lock}>Bloquear con PIN</Button>
      <p className="muted">Versión {APP_VERSION}</p>
    </div>
  );
}

export function Settings({ go }: { go: (route: Route) => void }) {
  const { user, store, refreshStore, refreshUser, showToast } = useApp();
  const users = useLiveQuery(() => (store ? db.users.where('storeId').equals(store.id).toArray() : []), [store?.id]);
  const pending = useLiveQuery(() => (store ? pendingSyncCount(store.id) : 0), [store?.id]);
  const [name, setName] = useState(store?.name ?? '');
  const [address, setAddress] = useState(store?.address ?? '');
  const [phone, setPhone] = useState(store?.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  const [cashierName, setCashierName] = useState('');
  const [cashierPin, setCashierPin] = useState('');
  const [pinMode, setPinMode] = useState<'idle' | 'current' | 'next'>('idle');
  const [currentPin, setCurrentPin] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user || !store) return null;
  const owner = user.role === 'owner';

  async function saveStore() {
    setBusy(true);
    setError(null);
    try {
      const saved = await updateStore(user!, { name, address, phone });
      refreshStore(saved);
      showToast('Datos guardados');
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function setRegime(taxRegime: TaxRegime) {
    try {
      const saved = await updateStore(user!, { taxRegime });
      refreshStore(saved);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function locate() {
    if (!navigator.geolocation) return;
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 });
      });
      const saved = await updateStore(user!, { lat: pos.coords.latitude, lng: pos.coords.longitude });
      refreshStore(saved);
      showToast('Ubicación guardada');
    } catch {
      setError('No pude leer la ubicación.');
    }
  }

  async function syncNow() {
    const transport = createTransport({
      url: import.meta.env.VITE_SUPABASE_URL,
      anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    });
    try {
      const engine = new SyncEngine(db, transport);
      await engine.flush(store!.id);
      await engine.pull(store!.id);
      showToast(
        transport.id === 'local'
          ? 'Sin servidor todavía. Todo sigue guardado en este celular.'
          : 'Sincronización lista.',
      );
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <div className="stack">
      <Back title="Ajustes" onBack={() => goBack({ name: 'more' }, go)} />
      {owner && (
        <>
          <Field label="Tienda" value={name} onChange={setName} />
          <Field label="Dirección" value={address} onChange={setAddress} />
          <Field label="Celular" value={phone} onChange={setPhone} inputMode="tel" />
          <Button disabled={busy} onClick={() => void saveStore()}>Guardar datos</Button>
          <p className="label">Régimen</p>
          {REGIMES.map((regime) => (
            <button
              key={regime.id}
              type="button"
              className={store.taxRegime === regime.id ? 'choice on' : 'choice'}
              onClick={() => void setRegime(regime.id)}
            >
              <strong>{regime.title}</strong>
              <span className="muted">{regime.help}</span>
            </button>
          ))}
          <p className="muted">
            {store.lat == null ? 'Sin ubicación guardada.' : `Ubicación guardada (${store.lat.toFixed(4)}, ${store.lng?.toFixed(4)}).`}
          </p>
          <Button variant="ghost" onClick={() => void locate()}>Actualizar ubicación</Button>
          <p className="muted">Autorizaste el tratamiento de datos el {formatWhen(store.consentAt)} · {store.consentVersion}</p>
          <h2>Cajeros</h2>
          <div className="list">
            {(users ?? []).filter((person) => person.role === 'cashier').map((person) => (
              <div key={person.id} className="row">
                <div>
                  <strong>{person.name}</strong>
                  <div className="muted">{person.active ? 'Activo' : 'Inactivo'}</div>
                </div>
                {person.active && (
                  <button type="button" className="chip" onClick={() => void deactivateUser(user, person.id)}>Desactivar</button>
                )}
              </div>
            ))}
          </div>
          <Field label="Nombre del cajero" value={cashierName} onChange={setCashierName} />
          <Field label="PIN de 4 números" value={cashierPin} onChange={setCashierPin} inputMode="numeric" />
          <Button
            variant="ghost"
            onClick={() => {
              void addCashier(user, { name: cashierName, pin: cashierPin })
                .then(() => {
                  setCashierName('');
                  setCashierPin('');
                  showToast('Cajero creado');
                })
                .catch((err: unknown) => setError(messageOf(err)));
            }}
          >
            Agregar cajero
          </Button>
        </>
      )}
      <h2>Tu PIN</h2>
      {pinMode === 'idle' && <Button variant="ghost" onClick={() => setPinMode('current')}>Cambiar PIN</Button>}
      {pinMode === 'current' && (
        <>
          <p>PIN actual</p>
          <PinPad
            value={currentPin}
            onChange={setCurrentPin}
            onFilled={() => {
              setNextPin('');
              setPinMode('next');
            }}
          />
        </>
      )}
      {pinMode === 'next' && (
        <>
          <p>PIN nuevo</p>
          <PinPad
            value={nextPin}
            onChange={setNextPin}
            onFilled={(next) => {
              void changePin(user, currentPin, next)
                .then(async () => {
                  const updated = await db.users.get(user.id);
                  if (updated) refreshUser(updated);
                  setPinMode('idle');
                  setCurrentPin('');
                  setNextPin('');
                  showToast('PIN actualizado');
                })
                .catch((err: unknown) => setError(messageOf(err)));
            }}
          />
        </>
      )}
      <div className="hero">
        <p>Cambios por sincronizar: {pending ?? 0}</p>
        <p className="muted">Cuando haya servidor, se envían sin repetir ventas.</p>
        <Button variant="ghost" testId="sync-now" onClick={() => void syncNow()}>Intentar sincronizar</Button>
      </div>
      {owner && (users ?? []).some((person) => person.role === 'cashier' && !person.active) && (
        <p className="muted">Un cajero inactivo puede volver con un PIN nuevo desde el dueño.</p>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      <p className="muted">Versión {APP_VERSION}. Los datos viven en este celular.</p>
    </div>
  );
}

export function AuditScreen({ go }: { go: (route: Route) => void }) {
  const { user } = useApp();
  const rows = useLiveQuery(() => (user && user.role === 'owner' ? listAudit(user) : []), [user?.id]);
  const users = useLiveQuery(() => (user ? db.users.where('storeId').equals(user.storeId).toArray() : []), [user?.storeId]);
  if (!user) return null;
  if (user.role !== 'owner') return <Forbidden onBack={() => go({ name: 'pos' })} />;
  const names = new Map((users ?? []).map((person) => [person.id, person.name]));
  return (
    <div className="stack">
      <Back title="Bitácora" onBack={() => goBack({ name: 'more' }, go)} />
      <div className="list">
        {(rows ?? []).map((row) => (
          <div key={row.id} className="row">
            <div>
              <strong>{actionLabel(row.action)}</strong>
              <div className="muted">{formatWhen(row.createdAt)} · {names.get(row.userId) ?? 'Alguien'}</div>
              <div className="muted">{detailText(row.detail)}</div>
            </div>
          </div>
        ))}
      </div>
      {(rows ?? []).length === 0 && <p className="muted">Todavía no hay movimientos sensibles.</p>}
    </div>
  );
}

function actionLabel(action: string): string {
  const labels: Record<string, string> = {
    'store.setup': 'Creó la tienda',
    'store.update': 'Cambió datos de la tienda',
    'user.create': 'Creó un usuario',
    'user.deactivate': 'Desactivó un usuario',
    'user.pin': 'Cambió un PIN',
    'sale.void': 'Anuló una venta',
    'sale.over_limit': 'Fió por encima del cupo',
    'abono.void': 'Anuló un abono',
    'stock.adjust': 'Ajustó inventario',
    'product.create': 'Creó un producto',
    'product.update': 'Cambió un producto',
    'product.deactivate': 'Ocultó un producto',
    'product.price': 'Cambió un precio',
    'purchase.create': 'Registró una compra',
    'shift.open': 'Abrió la caja',
    'shift.close': 'Cerró la caja',
    'movement.manual': 'Registró un movimiento de caja',
    'customer.create': 'Creó un cliente',
    'customer.update': 'Cambió un cliente',
  };
  return labels[action] ?? action;
}

function detailText(detail: Record<string, string | number | boolean | null>): string {
  return Object.values(detail)
    .filter((value) => value !== null && value !== '')
    .map((value) => String(value))
    .join(' · ');
}
