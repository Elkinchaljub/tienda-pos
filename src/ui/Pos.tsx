import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { formatCOP, isLowStock, saleTotal } from '../domain/money';
import { findByBarcode, searchProducts } from '../domain/search';
import type { ProductRecord } from '../domain/types';
import { saveProduct } from '../services/catalog';
import { Button, ProductArt, Qty, Sheet } from './components';
import { messageOf, PENDING_BARCODE } from './labels';
import type { Route } from './router';
import { useApp } from './state';

const FRACTIONS = [0.25, 0.5, 1, 2, 3, 5];

export function Pos({ go }: { go: (route: Route) => void }) {
  const { store, user, cart, addToCart, setQty, showToast } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Favoritos');
  const [fraction, setFraction] = useState<ProductRecord | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const products = useLiveQuery(
    () => (store ? db.products.where('storeId').equals(store.id).toArray() : []),
    [store?.id],
  );
  const shift = useLiveQuery(async () => {
    if (!store) return null;
    const shifts = await db.shifts.where('storeId').equals(store.id).toArray();
    return shifts.find((item) => item.status === 'open') ?? null;
  }, [store?.id]);

  useEffect(() => {
    if (!products) return;
    const code = sessionStorage.getItem(PENDING_BARCODE);
    if (!code) return;
    sessionStorage.removeItem(PENDING_BARCODE);
    const found = findByBarcode(products, code);
    if (!found) {
      showToast('Ese código no está.');
      if (user?.role === 'owner') {
        sessionStorage.setItem(PENDING_BARCODE, code);
        go({ name: 'product-form' });
      }
      return;
    }
    if (found.allowsFraction) setFraction(found);
    else {
      addToCart(found.id, 1);
      showToast('Agregado');
    }
  }, [products, addToCart, go, showToast, user?.role]);

  const categories = useMemo(() => {
    const names = new Set((products ?? []).filter((product) => product.active).map((product) => product.category));
    return ['Favoritos', 'Todos', ...names];
  }, [products]);

  const visible = useMemo(
    () => searchProducts(products ?? [], query, category),
    [products, query, category],
  );
  const low = (products ?? []).filter((product) => isLowStock(product)).length;

  const lines = cart
    .map((line) => {
      const product = (products ?? []).find((item) => item.id === line.productId && item.active);
      return product ? { ...line, product } : null;
    })
    .filter((line): line is { productId: string; qty: number; product: ProductRecord } => line !== null);
  const total = saleTotal(lines.map((line) => ({ qty: line.qty, price: line.product.price })));

  function add(product: ProductRecord) {
    if (product.allowsFraction) setFraction(product);
    else {
      addToCart(product.id, 1);
      showToast('Agregado');
    }
  }

  async function toggleFavorite(product: ProductRecord) {
    if (!user) return;
    try {
      await saveProduct(user, {
        id: product.id,
        name: product.name,
        price: product.price,
        cost: product.cost,
        barcode: product.barcode,
        category: product.category,
        unit: product.unit,
        allowsFraction: product.allowsFraction,
        minStock: product.minStock,
        favorite: !product.favorite,
        emoji: product.emoji,
        photo: product.photo,
      });
    } catch (error) {
      showToast(messageOf(error));
    }
  }

  if (!products) return <p className="muted">Cargando productos…</p>;

  return (
    <div>
      <div className="search-row">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar producto"
          aria-label="Buscar producto"
          data-testid="pos-search"
        />
        <button type="button" className="icon-btn" aria-label="Leer código" data-testid="open-scanner" onClick={() => go({ name: 'scanner' })}>
          📷
        </button>
      </div>
      {low > 0 && (
        <button type="button" className="notice notice-warn" style={{ width: '100%', marginTop: 10 }} onClick={() => go({ name: 'products' })}>
          {low} {low === 1 ? 'producto está' : 'productos están'} bajo el mínimo
        </button>
      )}
      {!query && (
        <div className="chips" style={{ marginTop: 10 }}>
          {categories.map((item) => (
            <button key={item} type="button" className={category === item ? 'chip on' : 'chip'} onClick={() => setCategory(item)}>
              {item}
            </button>
          ))}
        </div>
      )}
      {visible.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">🔍</div>
          <p>{category === 'Favoritos' ? 'Todavía no hay favoritos.' : 'Nada con ese nombre.'}</p>
          {category === 'Favoritos' && (
            <Button variant="ghost" onClick={() => setCategory('Todos')}>Ver todos</Button>
          )}
        </div>
      ) : (
        <div className="grid" style={{ marginTop: 12 }}>
          {visible.map((product) => {
            const qty = cart.find((line) => line.productId === product.id)?.qty ?? 0;
            return (
              <div key={product.id} className={isLowStock(product) ? 'tile low' : 'tile'}>
                {qty > 0 && <span className="qty-bubble">{formatQtySafe(qty)}</span>}
                <button
                  type="button"
                  className="tile-hit"
                  data-testid={`tile-${product.name}`}
                  data-barcode={product.barcode}
                  onClick={() => add(product)}
                >
                  <ProductArt emoji={product.emoji} photo={product.photo} category={product.category} />
                  <span className="tile-name">{product.name}</span>
                  <span className="tile-price money">{formatCOP(product.price)}</span>
                </button>
                {user?.role === 'owner' && (
                  <button type="button" className="star" aria-label="Favorito" onClick={() => void toggleFavorite(product)}>
                    {product.favorite ? '★' : '☆'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {lines.length > 0 && (
        <div className="cartbar">
          <button type="button" className="grow" style={{ border: 0, background: 'transparent', textAlign: 'left' }} onClick={() => setCartOpen(true)}>
            <strong className="money">{formatCOP(total)}</strong>
            <div className="cart-meta">{lines.length} {lines.length === 1 ? 'producto' : 'productos'}</div>
          </button>
          <Button
            block={false}
            testId="cart-pay"
            onClick={() => (shift ? go({ name: 'pay' }) : go({ name: 'caja' }))}
          >
            {shift ? 'Cobrar' : 'Abrir caja'}
          </Button>
        </div>
      )}

      {fraction && (
        <Sheet title={fraction.name} onClose={() => setFraction(null)}>
          <p className="muted" style={{ marginBottom: 10 }}>¿Cuánto?</p>
          <div className="pay-grid">
            {FRACTIONS.map((qty) => (
              <Button
                key={qty}
                variant="ghost"
                onClick={() => {
                  addToCart(fraction.id, qty);
                  setFraction(null);
                  showToast('Agregado');
                }}
              >
                <Qty qty={qty} unit={fraction.unit} />
              </Button>
            ))}
          </div>
        </Sheet>
      )}

      {cartOpen && (
        <Sheet title="Tu venta" onClose={() => setCartOpen(false)}>
          <div className="list">
            {lines.map((line) => (
              <div key={line.productId} className="row">
                <div>
                  <strong>{line.product.name}</strong>
                  <div className="money">{formatCOP(Math.round(line.qty * line.product.price))}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="icon-btn" aria-label="Quitar" onClick={() => setQty(line.productId, line.qty - (line.product.allowsFraction ? 0.5 : 1))}>−</button>
                  <button type="button" className="icon-btn" aria-label="Sumar" onClick={() => setQty(line.productId, line.qty + (line.product.allowsFraction ? 0.5 : 1))}>+</button>
                </div>
              </div>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function formatQtySafe(qty: number): string {
  if (Number.isInteger(qty)) return String(qty);
  return String(qty).replace('.', ',');
}
