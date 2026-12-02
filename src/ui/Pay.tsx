import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { cashPresets, changeDue, formatCOP, saleTotal } from '../domain/money';
import { normalize } from '../domain/search';
import type { PaymentMethod } from '../domain/types';
import { AppError } from '../services/errors';
import { checkout, voidSale, type CheckoutResult } from '../services/sales';
import { Back, Button, Field, Money, Notice, NumPad, Sheet } from './components';
import { CustomerForm } from './Fiado';
import { ReasonSheet } from './ReasonSheet';
import { messageOf, METHOD_LABEL, PENDING_CUSTOMER } from './labels';
import { goBack, type Route } from './router';
import { useApp } from './state';

const MIX: PaymentMethod[] = ['efectivo', 'nequi', 'daviplata', 'transferencia', 'fiado'];

export function Pay({ go }: { go: (route: Route) => void }) {
  const { store, user, cart, clearCart, showToast } = useApp();
  const products = useLiveQuery(
    () => (store ? db.products.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  const customers = useLiveQuery(
    () => (store ? db.customers.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  const shift = useLiveQuery(async () => {
    if (!store) return null;
    const shifts = await db.shifts.where('storeId').equals(store.id).toArray();
    return shifts.find((item) => item.status === 'open') ?? null;
  }, [store?.id]);

  const lines = useMemo(() => {
    return cart
      .map((line) => {
        const product = (products ?? []).find((item) => item.id === line.productId && item.active);
        return product ? { qty: line.qty, product } : null;
      })
      .filter((line): line is { qty: number; product: NonNullable<typeof products>[number] } => line !== null);
  }, [cart, products]);
  const total = saleTotal(lines.map((line) => ({ qty: line.qty, price: line.product.price })));

  const [mode, setMode] = useState<'methods' | 'cash' | 'fiado' | 'mixed'>('methods');
  const [received, setReceived] = useState(0);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerQuery, setCustomerQuery] = useState('');
  const [mixed, setMixed] = useState<Partial<Record<PaymentMethod, number>>>({});
  const [editMethod, setEditMethod] = useState<PaymentMethod>('efectivo');
  const [newCustomer, setNewCustomer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [override, setOverride] = useState(false);
  const [done, setDone] = useState<CheckoutResult | null>(null);
  const [voidOpen, setVoidOpen] = useState(false);

  useEffect(() => {
    const id = sessionStorage.getItem(PENDING_CUSTOMER);
    if (id) setCustomerId(id);
  }, []);

  async function charge(
    tenders: { method: PaymentMethod; amount: number; cashReceived?: number }[],
    allowOverLimit = false,
  ) {
    if (!user || saving) return;
    setSaving(true);
    setError(null);
    try {
      const result = await checkout(user, {
        lines: lines.map((line) => ({ productId: line.product.id, qty: line.qty })),
        tenders,
        customerId,
        allowOverLimit,
      });
      clearCart();
      sessionStorage.removeItem(PENDING_CUSTOMER);
      setDone(result);
    } catch (err) {
      setOverride(err instanceof AppError && err.code === 'limit' && user.role === 'owner');
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  if (products === undefined || shift === undefined) {
    return <p className="muted">Cargando…</p>;
  }

  if (done) {
    return (
      <div className="stack-lg" data-testid="sale-done">
        <div className="check">✅</div>
        <div className="hero" style={{ textAlign: 'center' }}>
          <p className="muted">Venta {done.sale.number}</p>
          <span className="big-money">{formatCOP(done.sale.total)}</span>
          {done.change > 0 && (
            <p className="ok-text" style={{ fontSize: 28, marginTop: 8 }} data-testid="change-due">
              Cambio {formatCOP(done.change)}
            </p>
          )}
          <p style={{ marginTop: 8 }}>{done.payments.map((payment) => METHOD_LABEL[payment.method]).join(' + ')}</p>
        </div>
        <Button testId="new-sale" onClick={() => go({ name: 'pos' })}>Nueva venta</Button>
        <Button variant="ghost" onClick={() => setVoidOpen(true)}>Anular esta venta</Button>
        {voidOpen && user && (
          <ReasonSheet
            title="¿Por qué se anula?"
            onClose={() => setVoidOpen(false)}
            onSave={async (reason) => {
              await voidSale(user, done.sale.id, reason);
              showToast('Venta anulada');
              go({ name: 'pos' });
            }}
          />
        )}
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div>
        <Back title="Cobrar" onBack={() => goBack({ name: 'pos' }, go)} />
        <div className="empty">
          <p>No hay productos en la venta.</p>
          <Button onClick={() => go({ name: 'pos' })}>Elegir productos</Button>
        </div>
      </div>
    );
  }

  if (!shift) {
    return (
      <div>
        <Back title="Cobrar" onBack={() => goBack({ name: 'pos' }, go)} />
        <div className="empty">
          <div className="empty-icon">💵</div>
          <p>Primero abre la caja.</p>
          <Button testId="pay-open-caja" onClick={() => go({ name: 'caja' })}>Abrir caja</Button>
        </div>
      </div>
    );
  }

  const presets = cashPresets(total);
  const cash = changeDue(total, received);
  const assigned = MIX.reduce((sum, method) => sum + (mixed[method] ?? 0), 0);
  const remaining = total - assigned;
  const filteredCustomers = (customers ?? [])
    .filter((customer) => customer.active)
    .filter((customer) => normalize(`${customer.name} ${customer.phone}`).includes(normalize(customerQuery)));

  return (
    <div className={mode === 'methods' ? '' : 'with-dock'} style={{ paddingBottom: mode === 'methods' ? 0 : undefined }}>
      <Back title="Cobrar" onBack={() => (mode === 'methods' ? goBack({ name: 'pos' }, go) : setMode('methods'))} />
      <div className="hero" style={{ marginBottom: 12 }}>
        <p className="muted">{lines.length} {lines.length === 1 ? 'producto' : 'productos'}</p>
        <span className="big-money" data-testid="pay-total">{formatCOP(total)}</span>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}

      {mode === 'methods' && (
        <div className="pay-grid" style={{ marginTop: 12 }}>
          <Button variant="cash" testId="pay-efectivo" disabled={saving} onClick={() => void charge([{ method: 'efectivo', amount: total, cashReceived: total }])}>Efectivo</Button>
          <Button variant="nequi" testId="pay-nequi" disabled={saving} onClick={() => void charge([{ method: 'nequi', amount: total }])}>Nequi</Button>
          <Button variant="davi" testId="pay-daviplata" disabled={saving} onClick={() => void charge([{ method: 'daviplata', amount: total }])}>Daviplata</Button>
          <Button variant="transfer" testId="pay-transferencia" disabled={saving} onClick={() => void charge([{ method: 'transferencia', amount: total }])}>Transferencia</Button>
          <Button variant="fiado" testId="pay-fiado" onClick={() => { setError(null); setMode('fiado'); }}>Fiado</Button>
          <Button variant="mix" testId="pay-mixto" onClick={() => { setError(null); setMode('mixed'); }}>Mixto</Button>
        </div>
      )}
      {mode === 'methods' && (
        <button
          type="button"
          className="btn btn-ghost btn-block"
          style={{ marginTop: 10 }}
          data-testid="pay-cambio"
          onClick={() => { setError(null); setReceived(total); setMode('cash'); }}
        >
          Calcular cambio
        </button>
      )}

      {mode === 'cash' && (
        <div className="stack">
          <p className="label">¿Con cuánto paga?</p>
          <div className="chips">
            {presets.map((preset) => (
              <button key={preset} type="button" className={received === preset ? 'chip on' : 'chip'} data-testid={preset === total ? 'cash-exact' : undefined} onClick={() => setReceived(preset)}>
                {preset === total ? 'Exacto' : formatCOP(preset)}
              </button>
            ))}
          </div>
          <div className="hero">
            <p className="muted">Recibido</p>
            <span className="big-money">{formatCOP(received)}</span>
            {received >= total ? (
              <p className="ok-text" style={{ fontSize: 22 }}>Cambio {formatCOP(cash.change)}</p>
            ) : (
              <p className="bad">Falta {formatCOP(cash.shortfall)}</p>
            )}
          </div>
          <NumPad value={received} onChange={setReceived} />
          <div className="dock">
            <Button testId="cash-confirm" disabled={saving || received < total} onClick={() => void charge([{ method: 'efectivo', amount: total, cashReceived: received }])}>
              {saving ? 'Guardando…' : 'Cobrar efectivo'}
            </Button>
          </div>
        </div>
      )}

      {mode === 'fiado' && (
        <div className="stack">
          <Field label="Buscar cliente" value={customerQuery} onChange={setCustomerQuery} placeholder="Nombre" />
          <div className="list">
            {filteredCustomers.map((customer) => {
              const room = customer.creditLimit - customer.balance;
              const selected = customer.id === customerId;
              return (
                <button
                  key={customer.id}
                  type="button"
                  className="row"
                  data-testid={`customer-${customer.name}`}
                  style={{ borderColor: selected ? '#0e7a45' : undefined }}
                  onClick={() => setCustomerId(customer.id)}
                >
                  <div>
                    <strong>{customer.name}</strong>
                    <div className="muted">Debe {formatCOP(customer.balance)} · cupo {formatCOP(room > 0 ? room : 0)}</div>
                  </div>
                  {selected && <span className="ok-text">Listo</span>}
                </button>
              );
            })}
          </div>
          <Button variant="ghost" onClick={() => setNewCustomer(true)}>Cliente nuevo</Button>
          {override && (
            <Button variant="danger" disabled={saving} onClick={() => void charge([{ method: 'fiado', amount: total }], true)}>
              Fiar de todas formas
            </Button>
          )}
          <div className="dock">
            <Button testId="fiado-confirm" disabled={saving || !customerId} onClick={() => void charge([{ method: 'fiado', amount: total }])}>
              {saving ? 'Guardando…' : 'Fiar'}
            </Button>
          </div>
        </div>
      )}

      {mode === 'mixed' && (
        <div className="stack">
          <Notice tone={remaining === 0 ? 'info' : 'warn'}>
            {remaining === 0 ? 'El pago cuadra.' : `Falta ${formatCOP(remaining)}`}
          </Notice>
          <div className="list">
            {MIX.map((method) => (
              <button
                key={method}
                type="button"
                className="row"
                style={{ borderColor: editMethod === method ? '#0e7a45' : undefined }}
                onClick={() => setEditMethod(method)}
              >
                <strong>{METHOD_LABEL[method]}</strong>
                <Money value={mixed[method] ?? 0} />
              </button>
            ))}
          </div>
          <NumPad
            value={mixed[editMethod] ?? 0}
            onChange={(amount) => {
              const others = assigned - (mixed[editMethod] ?? 0);
              const cap = Math.max(0, total - others);
              setMixed((prev) => ({ ...prev, [editMethod]: Math.min(amount, cap) }));
            }}
          />
          <Button
            variant="ghost"
            onClick={() => {
              const room = remaining;
              setMixed((prev) => ({ ...prev, efectivo: (prev.efectivo ?? 0) + room }));
              setEditMethod('efectivo');
            }}
          >
            Poner el resto en efectivo
          </Button>
          {(mixed.fiado ?? 0) > 0 && (
            <>
              <Field label="Cliente del fiado" value={customerQuery} onChange={setCustomerQuery} />
              <div className="list">
                {filteredCustomers.slice(0, 5).map((customer) => (
                  <button key={customer.id} type="button" className="row" onClick={() => setCustomerId(customer.id)}>
                    <strong>{customer.name}</strong>
                    {customer.id === customerId && <span className="ok-text">Listo</span>}
                  </button>
                ))}
              </div>
              <Button variant="ghost" onClick={() => setNewCustomer(true)}>Cliente nuevo</Button>
            </>
          )}
          {override && (
            <Button variant="danger" disabled={saving} onClick={() => void charge(mixedTenders(mixed), true)}>
              Fiar de todas formas
            </Button>
          )}
          <div className="dock">
            <Button
              testId="mixed-confirm"
              disabled={saving || remaining !== 0 || ((mixed.fiado ?? 0) > 0 && !customerId)}
              onClick={() => void charge(mixedTenders(mixed))}
            >
              {saving ? 'Guardando…' : 'Cobrar mixto'}
            </Button>
          </div>
        </div>
      )}

      {newCustomer && user && (
        <Sheet title="Cliente nuevo" onClose={() => setNewCustomer(false)}>
          <CustomerForm
            actor={user}
            onSaved={(id) => {
              setCustomerId(id);
              setNewCustomer(false);
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

function mixedTenders(mixed: Partial<Record<PaymentMethod, number>>) {
  return MIX.filter((method) => (mixed[method] ?? 0) > 0).map((method) => ({
    method,
    amount: mixed[method] ?? 0,
    cashReceived: method === 'efectivo' ? mixed[method] : undefined,
  }));
}
