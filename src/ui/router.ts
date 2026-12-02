export type Route =
  | { name: 'pos' }
  | { name: 'pay' }
  | { name: 'scanner' }
  | { name: 'sales' }
  | { name: 'products' }
  | { name: 'product-form'; id?: string }
  | { name: 'stock'; id: string }
  | { name: 'fiado' }
  | { name: 'customer'; id: string }
  | { name: 'purchases' }
  | { name: 'purchase-form' }
  | { name: 'caja' }
  | { name: 'reports' }
  | { name: 'more' }
  | { name: 'settings' }
  | { name: 'audit' }
  | { name: 'privacy' }
  | { name: 'terms' };

const ROOTS = new Set<Route['name']>(['pos', 'products', 'fiado', 'caja', 'more']);

export function isRoot(route: Route): boolean {
  return ROOTS.has(route.name);
}

export function formatRoute(route: Route): string {
  switch (route.name) {
    case 'pos':
      return '/vender';
    case 'pay':
      return '/cobrar';
    case 'scanner':
      return '/escaner';
    case 'sales':
      return '/ventas';
    case 'products':
      return '/productos';
    case 'product-form':
      return route.id ? `/producto/${route.id}` : '/producto/nuevo';
    case 'stock':
      return `/ajuste/${route.id}`;
    case 'fiado':
      return '/fiado';
    case 'customer':
      return `/cliente/${route.id}`;
    case 'purchases':
      return '/compras';
    case 'purchase-form':
      return '/compra/nueva';
    case 'caja':
      return '/caja';
    case 'reports':
      return '/reportes';
    case 'more':
      return '/mas';
    case 'settings':
      return '/ajustes';
    case 'audit':
      return '/bitacora';
    case 'privacy':
      return '/privacidad';
    case 'terms':
      return '/terminos';
    default: {
      const never: never = route;
      return never;
    }
  }
}

export function parseRoute(hash: string): Route {
  const path = (hash.replace(/^#/, '') || '/vender').split('?')[0];
  const parts = path.split('/').filter(Boolean);
  const [head, second] = parts;
  const rest = parts.slice(1).join('/');
  switch (head) {
    case 'vender':
      return { name: 'pos' };
    case 'cobrar':
      return { name: 'pay' };
    case 'escaner':
      return { name: 'scanner' };
    case 'ventas':
      return { name: 'sales' };
    case 'productos':
      return { name: 'products' };
    case 'producto':
      return second && second !== 'nuevo' ? { name: 'product-form', id: rest } : { name: 'product-form' };
    case 'ajuste':
      return second ? { name: 'stock', id: rest } : { name: 'products' };
    case 'fiado':
      return { name: 'fiado' };
    case 'cliente':
      return second ? { name: 'customer', id: rest } : { name: 'fiado' };
    case 'compras':
      return { name: 'purchases' };
    case 'compra':
      return { name: 'purchase-form' };
    case 'caja':
      return { name: 'caja' };
    case 'reportes':
      return { name: 'reports' };
    case 'mas':
      return { name: 'more' };
    case 'ajustes':
      return { name: 'settings' };
    case 'bitacora':
      return { name: 'audit' };
    case 'privacidad':
      return { name: 'privacy' };
    case 'terminos':
      return { name: 'terms' };
    default:
      return { name: 'pos' };
  }
}

export function goBack(fallback: Route, go: (route: Route) => void): void {
  const before = window.location.hash;
  window.history.back();
  window.setTimeout(() => {
    if (window.location.hash === before) go(fallback);
  }, 60);
}
