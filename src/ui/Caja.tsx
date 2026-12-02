import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { formatWhen } from '../domain/dates';
import { drawerBreakdown, drawerDifference, formatCOP } from '../domain/money';
import type { ManualMovementType } from '../domain/types';
import { addManualMovement, closeShift, openShift } from '../services/caja';
import { saleDetail, voidSale } from '../services/sales';
import { Back, Button, Field, Money, Notice, NumPad } from './components';
import { METHOD_LABEL, messageOf } from './labels';
import { ReasonSheet } from './ReasonSheet';
import { goBack, type Route } from './router';
import { useApp } from './state';

const BASES = [20000, 50000, 100000, 200000];

export function Caja({ go }: { go: (route: Route) => void }) {
  const { store, user } = useApp();
  const shifts = useLiveQuery(
    () => (store ? db.shifts.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  const open = shifts?.find((shift) => shift.status === 'open');
  const movements = useLiveQuery(
    () => (open ? db.movements.where('shiftId').equals(open.id).toArray() : []),
    [open?.id],
  );
  const sales = useLiveQuery(async () => {
    if (!store || !open) return [];
    const rows = await db.sales.where('storeId').equals(store.id).toArray();
    return rows.filter((sale) => sale.shiftId === open.id && sale.status === 'completed');
  }, [store?.id, open?.id]);
  const [base, setBase] = useState(50000);
  const [counted, setCounted] = useState(0);
  const [note, setNote] = useState('');
  const [closing, setClosing] = useState(false);
  const [expense, setExpense] = useState<ManualMovementType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  if (shifts === undefined || (open && movements === undefined)) return <p className="muted">Cargando caja…</p>;
  const last = [...shifts].filter((shift) => shift.status === 'closed').sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0];

  if (!open) {
    return (
      <div className="stack" data-testid="caja-closed">
        <div className="empty">
          <div className="empty-icon">💵</div>
          <h1>La caja está cerrada</h1>
          <p>¿Con cuánta plata arrancas?</p>
        </div>
        <div className="chips">
          {BASES.map((value) => (
            <button key={value} type="button" className={base === value ? 'chip on' : 'chip'} onClick={() => setBase(value)}>
              {formatCOP(value)}
            </button>
          ))}
        </div>
        <span className="big-money">{formatCOP(base)}</span>
        <NumPad value={base} onChange={setBase} />
        {last && (
          <p className="muted">
            Último cierre: {last.difference === 0 ? 'cuadró' : last.difference != null && last.difference < 0 ? `faltaron ${formatCOP(-last.difference)}` : `sobraron ${formatCOP(last.difference ?? 0)}`}
          </p>
        )}
        {error && <Notice tone="bad">{error}</Notice>}
        <Button
          testId="caja-confirm-open"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void openShift(user, base)
              .then(() => setBusy(false))
              .catch((err: unknown) => {
                setError(messageOf(err));
                setBusy(false);
              });
          }}
        >
          {busy ? 'Abriendo…' : 'Abrir caja'}
        </Button>
      </div>
    );
  }

  const breakdown = drawerBreakdown(movements ?? []);
  const preview = drawerDifference(breakdown.expected, counted);
  const rows: [string, number][] = [
    ['Base', breakdown.base],
    ['Ventas en efectivo', breakdown.ventasEfectivo],
    ['Abonos en efectivo', breakdown.abonosEfectivo],
    ['Gastos del negocio', breakdown.gastosNegocio],
    ['Gastos personales', breakdown.gastosPersonales],
    ['Retiros del dueño', breakdown.retiros],
    ['Compras en efectivo', breakdown.compras],
    ['Anulaciones de venta', breakdown.anulacionesVenta],
    ['Anulaciones de abono', breakdown.anulacionesAbono],
  ];

  return (
    <div className="stack" data-testid="caja-open">
      <div className="hero">
        <p className="muted">Debería haber</p>
        <span className="big-money" data-testid="expected-cash">{formatCOP(breakdown.expected)}</span>
        <p className="muted">{(sales ?? []).length} ventas en este turno · {formatCOP((sales ?? []).reduce((sum, sale) => sum + sale.total, 0))}</p>
      </div>
      <div className="kvs hero">
        {rows.filter(([, amount], index) => index === 0 || amount !== 0).map(([label, amount]) => (
          <div key={label}>
            <span>{label}</span>
            <Money value={amount} />
          </div>
        ))}
        <hr className="sep" />
        <div>
          <strong>Esperado en el cajón</strong>
          <Money value={breakdown.expected} />
        </div>
      </div>
      <p className="muted">Los gastos personales y los retiros salen del cajón, pero quedan aparte de los gastos del negocio.</p>
      {user.role === 'owner' && (
        <div className="stack">
          <Button variant="ghost" testId="expense-business" onClick={() => setExpense('gasto_negocio')}>Gasto del negocio</Button>
          <Button variant="ghost" testId="expense-personal" onClick={() => setExpense('gasto_personal')}>Gasto personal</Button>
          <Button variant="ghost" testId="withdrawal" onClick={() => setExpense('retiro')}>Retiro del dueño</Button>
        </div>
      )}
      <Button variant="ghost" onClick={() => go({ name: 'sales' })}>Ver ventas</Button>
      {!closing ? (
        <Button testId="start-close" onClick={() => { setCounted(breakdown.expected); setClosing(true); }}>Cerrar caja</Button>
      ) : (
        <div className="hero stack" data-testid="close-panel">
          <p className="label">¿Cuánto hay en el cajón?</p>
          <span className="big-money" data-testid="counted-cash">{formatCOP(counted)}</span>
          <p className={preview === 0 ? 'ok-text' : preview < 0 ? 'bad' : 'warn-text'} data-testid="caja-diff">
            {preview === 0 ? 'Cuadra' : preview < 0 ? `Faltan ${formatCOP(-preview)}` : `Sobran ${formatCOP(preview)}`}
          </p>
          <NumPad value={counted} onChange={setCounted} />
          <Field label="Nota" value={note} onChange={setNote} />
          {error && <Notice tone="bad">{error}</Notice>}
          <Button
            testId="caja-confirm-close"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void closeShift(user, counted, note)
                .then(() => {
                  setClosing(false);
                  setBusy(false);
                })
                .catch((err: unknown) => {
                  setError(messageOf(err));
                  setBusy(false);
                });
            }}
          >
            {busy ? 'Cerrando…' : 'Confirmar cierre'}
          </Button>
        </div>
      )}
      {expense && (
        <ExpenseSheet
          type={expense}
          onClose={() => setExpense(null)}
          onSave={async (amount, text) => {
            await addManualMovement(user, expense, amount, text);
            setExpense(null);
          }}
        />
      )}
    </div>
  );
}

function ExpenseSheet({
  type,
  onClose,
  onSave,
}: {
  type: ManualMovementType;
  onClose: () => void;
  onSave: (amount: number, note: string) => Promise<void>;
}) {
  const title = type === 'gasto_negocio' ? 'Gasto del negocio' : type === 'gasto_personal' ? 'Gasto personal' : 'Retiro del dueño';
  const chips = type === 'gasto_negocio'
    ? ['Arriendo', 'Servicios', 'Transporte', 'Otro gasto']
    : type === 'gasto_personal'
      ? ['Mercado de la casa', 'Gasto de la casa']
      : ['Retiro del dueño'];
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState(chips[0]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="hero stack">
      <h2>{title}</h2>
      <span className="big-money">{formatCOP(amount)}</span>
      <div className="chips">
        {chips.map((chip) => (
          <button key={chip} type="button" className={note === chip ? 'chip on' : 'chip'} onClick={() => setNote(chip)}>{chip}</button>
        ))}
      </div>
      <Field label="Para qué es" value={note} onChange={setNote} />
      <NumPad value={amount} onChange={setAmount} />
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="btn-row">
        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button
          testId="save-expense"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onSave(amount, note).catch((err: unknown) => {
              setError(messageOf(err));
              setBusy(false);
            });
          }}
        >
          Guardar
        </Button>
      </div>
    </div>
  );
}

export function SalesScreen({ go }: { go: (route: Route) => void }) {
  const { store, user, showToast } = useApp();
  const sales = useLiveQuery(async () => {
    if (!store) return [];
    const rows = await db.sales.where('storeId').equals(store.id).toArray();
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40);
  }, [store?.id]);
  const [voidId, setVoidId] = useState<string | null>(null);
  const [methods, setMethods] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancel = false;
    void (async () => {
      for (const sale of sales ?? []) {
        if (cancel) return;
        const detail = await saleDetail(sale.id);
        if (cancel) return;
        const label = detail.payments.map((payment) => METHOD_LABEL[payment.method]).join(' + ');
        setMethods((prev) => (prev[sale.id] === label ? prev : { ...prev, [sale.id]: label }));
      }
    })();
    return () => {
      cancel = true;
    };
  }, [sales]);

  if (!user) return null;
  return (
    <div className="stack">
      <Back title="Ventas" onBack={() => goBack({ name: 'caja' }, go)} />
      <div className="list">
        {(sales ?? []).map((sale) => (
          <div key={sale.id} className="row">
            <div>
              <strong>Venta {sale.number}</strong>
              <div className="muted">
                {formatWhen(sale.createdAt)} · {methods[sale.id] ?? '…'} · {sale.status === 'voided' ? 'Anulada' : 'Hecha'}
              </div>
              {sale.status === 'voided' && <div className="muted">{sale.voidReason}</div>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <Money value={sale.total} />
              {sale.status === 'completed' && (
                <button type="button" className="chip" data-testid={`void-${sale.number}`} onClick={() => setVoidId(sale.id)}>
                  Anular
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {(sales ?? []).length === 0 && <p className="muted">Todavía no hay ventas.</p>}
      {voidId && (
        <ReasonSheet
          title="Anular venta"
          onClose={() => setVoidId(null)}
          onSave={async (reason) => {
            await voidSale(user, voidId, reason);
            showToast('Venta anulada');
            setVoidId(null);
          }}
        />
      )}
    </div>
  );
}
