import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { formatCOP } from '../domain/money';
import { formatWhen } from '../domain/dates';
import { normalize } from '../domain/search';
import type { PaymentMethod, UserRecord } from '../domain/types';
import { createCustomer, customerActivity, registerAbono, updateCustomer } from '../services/fiado';
import { Back, Button, Field, Money, Notice, NumPad } from './components';
import { messageOf, METHOD_LABEL, PENDING_CUSTOMER } from './labels';
import { goBack, type Route } from './router';
import { useApp } from './state';

const ABONO_METHODS: Exclude<PaymentMethod, 'fiado'>[] = ['efectivo', 'nequi', 'daviplata', 'transferencia'];

export function CustomerForm({
  actor,
  onSaved,
}: {
  actor: UserRecord;
  onSaved: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [limit, setLimit] = useState(50000);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="stack">
      <Field label="Nombre" value={name} onChange={setName} testId="customer-name" />
      <Field label="Celular" value={phone} onChange={setPhone} inputMode="tel" testId="customer-phone" />
      <Field label="Dirección" value={address} onChange={setAddress} />
      <p className="label">Cupo</p>
      <div className="chips">
        {[20000, 50000, 100000, 200000].map((value) => (
          <button key={value} type="button" className={limit === value ? 'chip on' : 'chip'} onClick={() => setLimit(value)}>
            {formatCOP(value)}
          </button>
        ))}
      </div>
      <NumPad value={limit} onChange={setLimit} />
      <label className="choice" style={{ display: 'flex', gap: 10 }}>
        <input type="checkbox" checked={consent} data-testid="customer-consent" onChange={(event) => setConsent(event.target.checked)} style={{ width: 28, height: 28 }} />
        <span>El cliente autoriza guardar su nombre, celular, dirección y la deuda (Ley 1581 de 2012).</span>
      </label>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button
        testId="customer-save"
        disabled={busy || !consent}
        onClick={() => {
          setBusy(true);
          void createCustomer(actor, { name, phone, address, creditLimit: limit, consent })
            .then((customer) => onSaved(customer.id))
            .catch((err: unknown) => {
              setError(messageOf(err));
              setBusy(false);
            });
        }}
      >
        {busy ? 'Guardando…' : 'Guardar cliente'}
      </Button>
    </div>
  );
}

export function Fiado({ go }: { go: (route: Route) => void }) {
  const { store, user } = useApp();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const customers = useLiveQuery(
    () => (store ? db.customers.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  if (!store || !user) return null;
  const active = (customers ?? []).filter((customer) => customer.active);
  const cartera = active.reduce((sum, customer) => sum + customer.balance, 0);
  const visible = active.filter((customer) => normalize(`${customer.name} ${customer.phone}`).includes(normalize(query)));

  return (
    <div className="stack">
      <div className="hero">
        <p className="muted">Te deben</p>
        <span className="big-money" data-testid="cartera">{formatCOP(cartera)}</span>
        <p className="muted">{active.length} clientes</p>
      </div>
      <Field label="Buscar" value={query} onChange={setQuery} placeholder="Nombre o celular" />
      <div className="list">
        {visible.map((customer) => (
          <button key={customer.id} type="button" className="row" data-testid={`fiado-${customer.name}`} onClick={() => go({ name: 'customer', id: customer.id })}>
            <div>
              <strong>{customer.name}</strong>
              <div className="muted">{customer.phone}</div>
            </div>
            <Money value={customer.balance} />
          </button>
        ))}
      </div>
      {visible.length === 0 && <p className="muted">Nadie por aquí.</p>}
      {!creating ? (
        <Button testId="new-customer" onClick={() => setCreating(true)}>Cliente nuevo</Button>
      ) : (
        <div className="hero">
          <h2 style={{ marginBottom: 8 }}>Cliente nuevo</h2>
          <CustomerForm actor={user} onSaved={() => setCreating(false)} />
        </div>
      )}
    </div>
  );
}

export function CustomerScreen({ id, go }: { id: string; go: (route: Route) => void }) {
  const { user } = useApp();
  const customer = useLiveQuery(() => db.customers.get(id), [id]);
  const activity = useLiveQuery(() => customerActivity(id), [id]);
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<Exclude<PaymentMethod, 'fiado'>>('efectivo');
  const [paying, setPaying] = useState(false);
  const [limit, setLimit] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  if (customer === undefined) return <p className="muted">Cargando…</p>;
  if (!customer) return <p>No encontré al cliente.</p>;
  const room = customer.creditLimit - customer.balance;

  return (
    <div className="stack">
      <Back title={customer.name} onBack={() => goBack({ name: 'fiado' }, go)} />
      <div className="hero">
        <p className="muted">Debe</p>
        <span className="big-money" data-testid="customer-balance">{formatCOP(customer.balance)}</span>
        <p className="muted">Cupo {formatCOP(customer.creditLimit)} · puede fiar {formatCOP(Math.max(0, room))}</p>
        {customer.phone && <a href={`tel:${customer.phone}`}>{customer.phone}</a>}
        <p className="muted">Autorización de datos: sí</p>
      </div>
      <div className="btn-row">
        <Button testId="start-abono" disabled={customer.balance <= 0} onClick={() => { setPaying(true); setAmount(customer.balance); }}>
          Abonar
        </Button>
        <Button variant="ghost" onClick={() => {
          sessionStorage.setItem(PENDING_CUSTOMER, customer.id);
          go({ name: 'pos' });
        }}>
          Fiar
        </Button>
      </div>
      {user.role === 'owner' && (
        <Button variant="ghost" onClick={() => setLimit(customer.creditLimit)}>Cambiar cupo</Button>
      )}
      {paying && (
        <div className="hero stack">
          <p className="label">¿Cuánto abona?</p>
          <div className="chips">
            <button type="button" className="chip" onClick={() => setAmount(customer.balance)}>Todo</button>
            {[5000, 10000, 20000].filter((value) => value < customer.balance).map((value) => (
              <button key={value} type="button" className="chip" onClick={() => setAmount(value)}>{formatCOP(value)}</button>
            ))}
          </div>
          <span className="big-money">{formatCOP(amount)}</span>
          <NumPad value={amount} onChange={setAmount} />
          <div className="btn-row">
            {ABONO_METHODS.map((item) => (
              <Button key={item} variant={item === 'efectivo' ? 'cash' : item === 'nequi' ? 'nequi' : item === 'daviplata' ? 'davi' : 'transfer'} onClick={() => setMethod(item)}>
                {method === item ? `✓ ${METHOD_LABEL[item]}` : METHOD_LABEL[item]}
              </Button>
            ))}
          </div>
          {error && <Notice tone="bad">{error}</Notice>}
          <Button
            testId="save-abono"
            disabled={busy || amount <= 0}
            onClick={() => {
              setBusy(true);
              void registerAbono(user, { customerId: customer.id, amount, method })
                .then(() => {
                  setPaying(false);
                  setBusy(false);
                  setError(null);
                })
                .catch((err: unknown) => {
                  setError(messageOf(err));
                  setBusy(false);
                });
            }}
          >
            {busy ? 'Guardando…' : `Abonar por ${METHOD_LABEL[method]}`}
          </Button>
        </div>
      )}
      {limit != null && (
        <div className="hero stack">
          <p className="label">Nuevo cupo</p>
          <span className="big-money">{formatCOP(limit)}</span>
          <NumPad value={limit} onChange={setLimit} />
          <Button
            onClick={() => {
              void updateCustomer(user, customer.id, { creditLimit: limit }).then(() => setLimit(null));
            }}
          >
            Guardar cupo
          </Button>
        </div>
      )}
      <h2>Movimientos</h2>
      <div className="list">
        {(activity?.sales ?? []).map((sale) => (
          <div key={sale.id} className="row">
            <div>
              <strong>Venta {sale.number}</strong>
              <div className="muted">{formatWhen(sale.createdAt)} · {sale.status === 'voided' ? 'Anulada' : 'Fiado'} {formatCOP(sale.fiado)}</div>
            </div>
          </div>
        ))}
        {(activity?.abonos ?? []).map((abono) => (
          <div key={abono.id} className="row">
            <div>
              <strong>Abono {formatCOP(abono.amount)}</strong>
              <div className="muted">{formatWhen(abono.createdAt)} · {METHOD_LABEL[abono.method]} · {abono.status === 'voided' ? 'Anulado' : 'Recibido'}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
