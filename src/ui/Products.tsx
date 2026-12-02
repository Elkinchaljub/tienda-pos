import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { formatCOP, formatStock, isLowStock, marginPercent } from '../domain/money';
import { normalize, searchProducts } from '../domain/search';
import type { Unit } from '../domain/types';
import { adjustStock, deactivateProduct, saveProduct } from '../services/catalog';
import { CATEGORIES } from '../db/seed';
import { Back, Button, Field, Forbidden, Notice, ProductArt } from './components';
import { resizeImage } from './image';
import { EMOJIS, messageOf, PENDING_BARCODE } from './labels';
import { goBack, type Route } from './router';
import { useApp } from './state';

export function Products({ go }: { go: (route: Route) => void }) {
  const { store, user } = useApp();
  const [query, setQuery] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);
  const products = useLiveQuery(
    () => (store ? db.products.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  const hint = useLiveQuery(async () => (await db.meta.get('hint:prices')) ?? null, []);
  const visible = useMemo(() => {
    const found = searchProducts(products ?? [], query, 'Todos').filter((product) => (onlyLow ? isLowStock(product) : true));
    return found;
  }, [products, query, onlyLow]);

  if (!user) return null;
  return (
    <div className="stack">
      {user.role === 'owner' && hint === null && (
        <div className="notice notice-warn">
          Los precios del catálogo son de ejemplo. Ajústalos a tu tienda.
          <div>
            <button
              type="button"
              className="chip"
              style={{ marginTop: 8 }}
              onClick={() => void db.meta.put({ key: 'hint:prices', value: '1' })}
            >
              Ya los revisé
            </button>
          </div>
        </div>
      )}
      <div className="search-row">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar" aria-label="Buscar producto" />
      </div>
      <div className="chips">
        <button type="button" className={onlyLow ? 'chip on' : 'chip'} onClick={() => setOnlyLow((value) => !value)}>
          Bajo mínimo
        </button>
      </div>
      <div className="list">
        {visible.map((product) => (
          <button
            key={product.id}
            type="button"
            className="row"
            data-testid={`product-${product.name}`}
            onClick={() => (user.role === 'owner' ? go({ name: 'product-form', id: product.id }) : go({ name: 'product-form', id: product.id }))}
          >
            <ProductArt emoji={product.emoji} photo={product.photo} category={product.category} size={48} />
            <div style={{ flex: 1 }}>
              <strong>{product.name}</strong>
              <div className="muted">
                {formatCOP(product.price)} · hay {formatStock(product.stock)}
                {isLowStock(product) ? ' · bajo mínimo' : ''}
              </div>
              {user.role === 'owner' && product.cost > 0 && (
                <div className="muted">Costo {formatCOP(product.cost)} · {marginText(product.cost, product.price)}</div>
              )}
            </div>
          </button>
        ))}
      </div>
      {user.role === 'owner' && (
        <Button testId="new-product" onClick={() => go({ name: 'product-form' })}>Nuevo producto</Button>
      )}
      {normalize(query) && visible.length === 0 && <p className="muted">Nada con ese nombre.</p>}
    </div>
  );
}

function marginText(cost: number, price: number): string {
  const margin = marginPercent(cost, price);
  if (margin === null) return 'Sin costo';
  return `Margen ${Math.round(margin)} %`;
}

export function ProductForm({ id, go }: { id?: string; go: (route: Route) => void }) {
  const { user, showToast } = useApp();
  const existing = useLiveQuery(async () => {
    if (!id) return null;
    return (await db.products.get(id)) ?? null;
  }, [id]);
  const [name, setName] = useState('');
  const [price, setPrice] = useState(0);
  const [cost, setCost] = useState(0);
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('Otros');
  const [unit, setUnit] = useState<Unit>('und');
  const [fraction, setFraction] = useState(false);
  const [stock, setStock] = useState(0);
  const [minStock, setMinStock] = useState(3);
  const [favorite, setFavorite] = useState(false);
  const [emoji, setEmoji] = useState('📦');
  const [photo, setPhoto] = useState<string | null>(null);
  const [more, setMore] = useState(Boolean(id));
  const [moneyField, setMoneyField] = useState<'price' | 'cost' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const code = sessionStorage.getItem(PENDING_BARCODE);
    if (code && !id) {
      sessionStorage.removeItem(PENDING_BARCODE);
      setBarcode(code);
      setMore(true);
    }
  }, [id]);

  useEffect(() => {
    if (!existing || loaded.current) return;
    loaded.current = true;
    setName(existing.name);
    setPrice(existing.price);
    setCost(existing.cost);
    setBarcode(existing.barcode);
    setCategory(existing.category);
    setUnit(existing.unit);
    setFraction(existing.allowsFraction);
    setStock(existing.stock);
    setMinStock(existing.minStock);
    setFavorite(existing.favorite);
    setEmoji(existing.emoji);
    setPhoto(existing.photo);
    setMoneyField(null);
    setMore(true);
  }, [existing]);

  if (!user) return null;
  if (user.role !== 'owner') {
    if (id && existing === undefined) return <p className="muted">Cargando…</p>;
    if (!existing) return <Forbidden onBack={() => go({ name: 'pos' })} />;
    return (
      <div className="stack">
        <Back title={existing.name} onBack={() => goBack({ name: 'products' }, go)} />
        <ProductArt emoji={existing.emoji} photo={existing.photo} category={existing.category} size={84} />
        <span className="big-money">{formatCOP(existing.price)}</span>
        <p>Hay {formatStock(existing.stock)}</p>
      </div>
    );
  }
  if (id && existing === undefined) return <p className="muted">Cargando…</p>;
  if (id && existing === null) return <p>No encontré el producto.</p>;

  const margin = marginText(cost, price);

  return (
    <div className="stack">
      <Back title={id ? 'Producto' : 'Nuevo'} onBack={() => goBack({ name: 'products' }, go)} />
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <ProductArt emoji={emoji} photo={photo} category={category} size={72} />
        <div>
          <strong>{name || 'Sin nombre'}</strong>
          <div className="muted">{margin}</div>
        </div>
      </div>
      <Field label="Nombre" value={name} onChange={setName} testId="product-name" autoFocus={!id} />
      <button type="button" className="choice" data-testid="edit-price" onClick={() => setMoneyField('price')}>
        <span className="muted">Precio de venta</span>
        <strong className="big-money">{formatCOP(price)}</strong>
      </button>
      <div className="emoji-row">
        {EMOJIS.map((item) => (
          <button key={item} type="button" className={emoji === item ? 'on' : ''} onClick={() => { setEmoji(item); setPhoto(null); }}>
            {item}
          </button>
        ))}
      </div>
      <input
        ref={fileRef}
        hidden
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          void resizeImage(file).then(setPhoto).catch((err: unknown) => setError(messageOf(err)));
        }}
      />
      <Button variant="ghost" onClick={() => fileRef.current?.click()}>Tomar foto</Button>
      <Button variant="ghost" onClick={() => setMore((value) => !value)}>{more ? 'Ocultar detalles' : 'Más detalles'}</Button>
      {more && (
        <>
          <button type="button" className="choice" onClick={() => setMoneyField('cost')}>
            <span className="muted">Costo</span>
            <strong>{formatCOP(cost)}</strong>
          </button>
          <Field label="Código de barras" value={barcode} onChange={setBarcode} inputMode="numeric" testId="product-barcode" />
          <div className="chips">
            {CATEGORIES.map((item) => (
              <button key={item} type="button" className={category === item ? 'chip on' : 'chip'} onClick={() => setCategory(item)}>{item}</button>
            ))}
          </div>
          <div className="chips">
            {([['und', 'Unidad'], ['lb', 'Libra'], ['kg', 'Kilo']] as const).map(([value, label]) => (
              <button key={value} type="button" className={unit === value ? 'chip on' : 'chip'} onClick={() => { setUnit(value); if (value !== 'und') setFraction(true); }}>
                {label}
              </button>
            ))}
          </div>
          <label className="choice" style={{ display: 'flex', gap: 10 }}>
            <input type="checkbox" checked={fraction} onChange={(event) => setFraction(event.target.checked)} />
            Se vende por pedazos (media libra, media panela)
          </label>
          <label className="choice" style={{ display: 'flex', gap: 10 }}>
            <input type="checkbox" checked={favorite} onChange={(event) => setFavorite(event.target.checked)} />
            Favorito en la venta
          </label>
          {!id && (
            <div className="row">
              <span>Cantidad inicial: {stock}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="icon-btn" onClick={() => setStock((value) => Math.max(0, value - 1))}>−</button>
                <button type="button" className="icon-btn" onClick={() => setStock((value) => value + 1)}>+</button>
              </div>
            </div>
          )}
          <div className="row">
            <span>Mínimo: {minStock}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="icon-btn" onClick={() => setMinStock((value) => Math.max(0, value - 1))}>−</button>
              <button type="button" className="icon-btn" onClick={() => setMinStock((value) => value + 1)}>+</button>
            </div>
          </div>
          {id && (
            <Button variant="ghost" onClick={() => go({ name: 'stock', id })}>Ajustar inventario</Button>
          )}
        </>
      )}
      {moneyField && (
        <MoneyEditor
          title={moneyField === 'price' ? 'Precio de venta' : 'Costo'}
          value={moneyField === 'price' ? price : cost}
          onChange={(value) => (moneyField === 'price' ? setPrice(value) : setCost(value))}
          onClose={() => setMoneyField(null)}
        />
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button
        testId="save-product"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void saveProduct(user, {
            id,
            name,
            price,
            cost,
            barcode,
            category,
            unit,
            allowsFraction: fraction,
            stock,
            minStock,
            favorite,
            emoji,
            photo,
          })
            .then(() => {
              showToast('Producto guardado');
              go({ name: 'products' });
            })
            .catch((err: unknown) => {
              setError(messageOf(err));
              setBusy(false);
            });
        }}
      >
        {busy ? 'Guardando…' : 'Guardar'}
      </Button>
      {id && (
        <Button
          variant="danger"
          onClick={() => {
            void deactivateProduct(user, id).then(() => go({ name: 'products' }));
          }}
        >
          Quitar del catálogo
        </Button>
      )}
    </div>
  );
}

function MoneyEditor({
  title,
  value,
  onChange,
  onClose,
}: {
  title: string;
  value: number;
  onChange: (value: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="hero stack">
      <p className="label">{title}</p>
      <span className="big-money">{formatCOP(value)}</span>
      <Pad value={value} onChange={onChange} />
      <Button onClick={onClose}>Listo</Button>
    </div>
  );
}

function Pad({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'Borrar'];
  return (
    <div className="pad">
      {keys.map((key) => (
        <button
          key={key}
          type="button"
          className="pad-key"
          onClick={() => {
            if (key === 'C') onChange(0);
            else if (key === 'Borrar') onChange(Math.floor(value / 10));
            else {
              const next = Number(`${value === 0 ? '' : value}${key}`);
              if (next <= 999_999_999) onChange(next);
            }
          }}
        >
          {key}
        </button>
      ))}
    </div>
  );
}

export function StockScreen({ id, go }: { id: string; go: (route: Route) => void }) {
  const { user, showToast } = useApp();
  const product = useLiveQuery(() => db.products.get(id), [id]);
  const [target, setTarget] = useState<number | null>(null);
  const [reason, setReason] = useState<'conteo' | 'perdida' | 'consumo_propio' | 'otro'>('conteo');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = product ? (target ?? product.stock) : 0;
  if (!user) return null;
  if (user.role !== 'owner') return <Forbidden onBack={() => go({ name: 'pos' })} />;
  if (!product) return <p className="muted">Cargando…</p>;
  const step = product.allowsFraction ? 0.5 : 1;
  const reasons = [
    ['conteo', 'Conté el estante'],
    ['perdida', 'Se dañó o se perdió'],
    ['consumo_propio', 'Lo consumí en la tienda'],
    ['otro', 'Otro motivo'],
  ] as const;

  return (
    <div className="stack">
      <Back title="Ajuste" onBack={() => goBack({ name: 'product-form', id }, go)} />
      <div className="hero">
        <p>{product.name}</p>
        <p className="muted">Hay {formatStock(product.stock)}</p>
        <span className="big-money">{formatStock(current)}</span>
        <p className="muted">Así va a quedar</p>
      </div>
      <div className="chips">
        {[-5, -1, -step, step, 1, 5].filter((value, index, list) => list.indexOf(value) === index).map((delta) => (
          <button key={delta} type="button" className="chip" onClick={() => setTarget(Math.max(0, Math.round((current + delta) * 1000) / 1000))}>
            {delta > 0 ? `+${delta}` : delta}
          </button>
        ))}
      </div>
      <div className="stack">
        {reasons.map(([value, label]) => (
          <button key={value} type="button" className={reason === value ? 'choice on' : 'choice'} onClick={() => setReason(value)}>
            {label}
          </button>
        ))}
      </div>
      <Field label="Nota" value={note} onChange={setNote} placeholder={reason === 'otro' ? 'Escribe el motivo' : 'Opcional'} />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button
        testId="save-stock"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void adjustStock(user, product.id, current, reason, note)
            .then(() => {
              showToast('Inventario actualizado');
              go({ name: 'products' });
            })
            .catch((err: unknown) => {
              setError(messageOf(err));
              setBusy(false);
            });
        }}
      >
        Guardar ajuste
      </Button>
    </div>
  );
}
