import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { AuditScreen, More, Settings } from './More';
import { Caja, SalesScreen } from './Caja';
import { CustomerScreen, Fiado } from './Fiado';
import { LegalScreen } from './Legal';
import { Pay } from './Pay';
import { Pos } from './Pos';
import { ProductForm, Products, StockScreen } from './Products';
import { PurchaseForm, Purchases } from './Purchases';
import { Reports } from './Reports';
import { ScannerScreen } from './Scanner';
import { isRoot, type Route } from './router';
import { useApp } from './state';

export function Shell({ route, go }: { route: Route; go: (route: Route) => void }) {
  const app = useApp();
  const root = isRoot(route);
  const withCart = route.name === 'pos' && app.cart.length > 0;
  return (
    <div className="app">
      {root && <TopBar go={go} />}
      {!app.online && (
        <div className="offline-banner" data-testid="offline-banner">
          Sin internet. La tienda sigue trabajando.
        </div>
      )}
      <div className={`screen${root ? ' with-nav' : ''}${withCart ? ' with-cart' : ''}`}>{renderScreen(route, go)}</div>
      {root && <Nav route={route} go={go} />}
      {app.toast && (
        <div className="toast" role="status">
          {app.toast}
        </div>
      )}
    </div>
  );
}

function renderScreen(route: Route, go: (route: Route) => void) {
  switch (route.name) {
    case 'pos':
      return <Pos go={go} />;
    case 'pay':
      return <Pay go={go} />;
    case 'scanner':
      return <ScannerScreen go={go} />;
    case 'sales':
      return <SalesScreen go={go} />;
    case 'products':
      return <Products go={go} />;
    case 'product-form':
      return <ProductForm id={route.id} go={go} />;
    case 'stock':
      return <StockScreen id={route.id} go={go} />;
    case 'fiado':
      return <Fiado go={go} />;
    case 'customer':
      return <CustomerScreen id={route.id} go={go} />;
    case 'purchases':
      return <Purchases go={go} />;
    case 'purchase-form':
      return <PurchaseForm go={go} />;
    case 'caja':
      return <Caja go={go} />;
    case 'reports':
      return <Reports go={go} />;
    case 'more':
      return <More go={go} />;
    case 'settings':
      return <Settings go={go} />;
    case 'audit':
      return <AuditScreen go={go} />;
    case 'privacy':
      return <LegalScreen kind="privacy" go={go} />;
    case 'terms':
      return <LegalScreen kind="terms" go={go} />;
    default: {
      const never: never = route;
      return never;
    }
  }
}

function TopBar({ go }: { go: (route: Route) => void }) {
  const { store, user } = useApp();
  const shift = useLiveQuery(async () => {
    if (!store) return null;
    const shifts = await db.shifts.where('storeId').equals(store.id).toArray();
    return shifts.find((item) => item.status === 'open') ?? null;
  }, [store?.id]);

  return (
    <header className="top">
      <div>
        <div className="store-name">{store?.name}</div>
        <div className="who">
          {user?.name} · {user?.role === 'owner' ? 'Dueño' : 'Cajero'}
        </div>
      </div>
      <div className="pills">
        <button type="button" className={shift ? 'pill ok' : 'pill'} data-testid="caja-pill" onClick={() => go({ name: 'caja' })}>
          {shift ? 'Caja abierta' : 'Caja cerrada'}
        </button>
      </div>
    </header>
  );
}

const TABS: { route: Route; label: string; icon: string; test: string }[] = [
  { route: { name: 'pos' }, label: 'Vender', icon: '🧾', test: 'nav-pos' },
  { route: { name: 'products' }, label: 'Productos', icon: '📦', test: 'nav-products' },
  { route: { name: 'fiado' }, label: 'Fiado', icon: '📒', test: 'nav-fiado' },
  { route: { name: 'caja' }, label: 'Caja', icon: '💵', test: 'nav-caja' },
  { route: { name: 'more' }, label: 'Más', icon: '⋯', test: 'nav-more' },
];

function Nav({ route, go }: { route: Route; go: (route: Route) => void }) {
  return (
    <nav className="nav" aria-label="Secciones">
      {TABS.map((tab) => (
        <button
          key={tab.test}
          type="button"
          className={route.name === tab.route.name ? 'on' : ''}
          data-testid={tab.test}
          onClick={() => go(tab.route)}
        >
          <span className="nav-icon">{tab.icon}</span>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
