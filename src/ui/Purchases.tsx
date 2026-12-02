import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { costAlertSentence, formatCOP, formatQty } from '../domain/money';
import { normalize } from '../domain/search';
import type { CostAlert, ProductRecord } from '../domain/types';
import { applySuggestedPrice, registerPurchase } from '../services/purchases';
import { Back, Button, Field, Forbidden, Notice, NumPad, ProductArt } from './components';
import { messageOf } from './labels';
import { goBack, type Route } from './router';
import { useApp } from './state';

interface DraftLine {
  product: ProductRecord;
  qty: number;
  unitCost: number;
}

export function Purchases({ go }: { go: (route: Route) => void }) {
  const { store, user } = useApp();
  const purchases = useLiveQuery(
    () => (store ? db.purchases.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  const suppliers = useLiveQuery(
    () => (store ? db.suppliers.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  const lines = useLiveQuery(
    () => (store ? db.purchaseLines.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  if (!user) return null;
  if (user.role !== 'owner') return <Forbidden onBack={() => go({ name: 'pos' })} />;
  const supplierName = new Map((suppliers ?? []).map((supplier) => [supplier.id, supplier.name]));
  const ordered = [...(purchases ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="stack">
      <Back title="Compras" onBack={() => goBack({ name: 'more' }, go)} />
      <Button testId="new-purchase" onClick={() => go({ name: 'purchase-form' })}>Registrar compra</Button>
      <div className="list">
        {ordered.map((purchase) => {
          const raised = (lines ?? []).filter((line) => line.purchaseId === purchase.id && line.previousCost > 0 && line.unitCost > line.previousCost);
          return (
            <div key={purchase.id} className="row">
              <div>
                <strong>{supplierName.get(purchase.supplierId) ?? 'Proveedor'}</strong>
                <div className="muted">{formatCOP(purchase.total)}{purchase.paidFromDrawer ? ' · salió de la caja' : ''}</div>
                {raised.length > 0 && <div className="warn-text">{raised.length} {raised.length === 1 ? 'producto subió' : 'productos subieron'}</div>}
              </div>
            </div>
          );
        })}
      </div>
      {ordered.length === 0 && <p className="muted">Todavía no registras compras.</p>}
    </div>
  );
}

export function PurchaseForm({ go }: { go: (route: Route) => void }) {
  const { store, user, showToast } = useApp();
  const products = useLiveQuery(
    () => (store ? db.products.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  const [supplier, setSupplier] = useState('');
  const [phone, setPhone] = useState('');
  const [fromDrawer, setFromDrawer] = useState(true);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<ProductRecord | null>(null);
  const [qty, setQty] = useState(1);
  const [cost, setCost] = useState(0);
  const [alerts, setAlerts] = useState<CostAlert[] | null>(null);
  const [applied, setApplied] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const total = lines.reduce((sum, line) => sum + Math.round(line.qty * line.unitCost), 0);
  const choices = useMemo(
    () => (products ?? []).filter((product) => product.active && normalize(product.name).includes(normalize(query))).slice(0, 30),
    [products, query],
  );

  if (!user) return null;
  if (user.role !== 'owner') return <Forbidden onBack={() => go({ name: 'pos' })} />;

  if (alerts) {
    return (
      <div className="stack" data-testid="cost-alerts">
        <h1>Subió el costo</h1>
        {alerts.map((alert) => (
          <div key={alert.productId} className="hero stack">
            <p>{costAlertSentence(alert)}</p>
            {alert.suggestedPrice != null && (
              <p>Precio sugerido <strong>{formatCOP(alert.suggestedPrice)}</strong></p>
            )}
            {alert.suggestedPrice != null && !applied.includes(alert.productId) && (
              <Button
                testId={`apply-price-${alert.productName}`}
                onClick={() => {
                  void applySuggestedPrice(user, alert.productId, alert.suggestedPrice!).then(() => {
                    setApplied((prev) => [...prev, alert.productId]);
                    showToast('Precio actualizado');
                  });
                }}
              >
                Usar este precio
              </Button>
            )}
            {applied.includes(alert.productId) && <p className="ok-text">Precio actualizado</p>}
          </div>
        ))}
        <Button testId="alerts-done" variant="ghost" onClick={() => go({ name: 'purchases' })}>Ahora no</Button>
      </div>
    );
  }

  return (
    <div className="stack">
      <Back title="Nueva compra" onBack={() => goBack({ name: 'purchases' }, go)} />
      <Field label="Proveedor" value={supplier} onChange={setSupplier} testId="supplier-name" placeholder="Nombre" />
      <Field label="Celular (opcional)" value={phone} onChange={setPhone} inputMode="tel" />
      <label className="choice" style={{ display: 'flex', gap: 10 }}>
        <input type="checkbox" checked={fromDrawer} data-testid="paid-from-drawer" onChange={(event) => setFromDrawer(event.target.checked)} />
        Pagué en efectivo de la caja
      </label>
      <div className="list">
        {lines.map((line) => (
          <div key={line.product.id} className="row">
            <div>
              <strong>{line.product.name}</strong>
              <div className="muted">
                {formatQty(line.qty)} × {formatCOP(line.unitCost)}
                {line.unitCost > line.product.cost && line.product.cost > 0 ? ' · sube' : ''}
              </div>
            </div>
            <button type="button" className="icon-btn" aria-label="Quitar" onClick={() => setLines((prev) => prev.filter((item) => item.product.id !== line.product.id))}>×</button>
          </div>
        ))}
      </div>
      <Button variant="ghost" testId="add-purchase-line" onClick={() => setPicking(true)}>Agregar producto</Button>
      <div className="hero">
        <p className="muted">Total</p>
        <span className="big-money">{formatCOP(total)}</span>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button
        testId="save-purchase"
        disabled={busy || lines.length === 0}
        onClick={() => {
          setBusy(true);
          void registerPurchase(user, {
            supplierName: supplier,
            supplierPhone: phone,
            paidFromDrawer: fromDrawer,
            lines: lines.map((line) => ({ productId: line.product.id, qty: line.qty, unitCost: line.unitCost })),
          })
            .then((result) => {
              if (result.alerts.length > 0) setAlerts(result.alerts);
              else {
                showToast('Compra guardada');
                go({ name: 'purchases' });
              }
            })
            .catch((err: unknown) => {
              setError(messageOf(err));
              setBusy(false);
            });
        }}
      >
        {busy ? 'Guardando…' : 'Guardar compra'}
      </Button>

      {picking && (
        <div className="hero stack">
          {!draft ? (
            <>
              <Field label="Producto" value={query} onChange={setQuery} />
              <div className="list">
                {choices.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    className="row"
                    data-testid={`buy-${product.name}`}
                    onClick={() => {
                      setDraft(product);
                      setQty(1);
                      setCost(product.cost);
                    }}
                  >
                    <ProductArt emoji={product.emoji} photo={product.photo} category={product.category} size={42} />
                    <div style={{ flex: 1 }}>
                      <strong>{product.name}</strong>
                      <div className="muted">Costo actual {formatCOP(product.cost)}</div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <strong>{draft.name}</strong>
              <p className="muted">Costo anterior {formatCOP(draft.cost)}</p>
              <div className="chips">
                {[1, 2, 6, 12, 24].map((value) => (
                  <button key={value} type="button" className={qty === value ? 'chip on' : 'chip'} onClick={() => setQty(value)}>{value}</button>
                ))}
              </div>
              <p className="label">Costo nuevo</p>
              <span className="big-money">{formatCOP(cost)}</span>
              {draft.cost > 0 && cost > draft.cost && (
                <p className="warn-text">Sube {Math.round(((cost - draft.cost) / draft.cost) * 100)} %</p>
              )}
              <NumPad value={cost} onChange={setCost} />
              <Button
                testId="add-line-confirm"
                onClick={() => {
                  setLines((prev) => {
                    const without = prev.filter((line) => line.product.id !== draft.id);
                    return [...without, { product: draft, qty, unitCost: cost }];
                  });
                  setDraft(null);
                  setPicking(false);
                  setQuery('');
                }}
              >
                Agregar
              </Button>
            </>
          )}
          <Button variant="ghost" onClick={() => { setPicking(false); setDraft(null); }}>Cerrar</Button>
        </div>
      )}
    </div>
  );
}
