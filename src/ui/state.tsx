import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { roundQty } from '../domain/money';
import type { StoreRecord, UserRecord } from '../domain/types';
import { getStore } from '../services/auth';
import { recordUsage } from '../services/reports';

export interface CartLine {
  productId: string;
  qty: number;
}

interface AppState {
  ready: boolean;
  bootError: string | null;
  store: StoreRecord | null;
  user: UserRecord | null;
  online: boolean;
  cart: CartLine[];
  toast: string | null;
  showToast: (message: string) => void;
  setSession: (store: StoreRecord, user: UserRecord) => void;
  refreshStore: (store: StoreRecord) => void;
  refreshUser: (user: UserRecord) => void;
  lock: () => void;
  addToCart: (productId: string, qty?: number) => void;
  setQty: (productId: string, qty: number) => void;
  clearCart: () => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [store, setStore] = useState<StoreRecord | null>(null);
  const [user, setUser] = useState<UserRecord | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    let cancel = false;
    getStore()
      .then((found) => {
        if (!cancel) setStore(found ?? null);
      })
      .catch((error: unknown) => {
        if (!cancel) {
          setBootError(error instanceof Error ? error.message : 'No pude abrir la memoria del celular.');
        }
      })
      .finally(() => {
        if (!cancel) setReady(true);
      });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    void recordUsage(user, 'session');
    const id = window.setInterval(() => {
      void recordUsage(user, 'heartbeat');
    }, 60 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [user]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const addToCart = useCallback((productId: string, qty = 1) => {
    setCart((prev) => {
      const index = prev.findIndex((line) => line.productId === productId);
      if (index >= 0) {
        const next = [...prev];
        next[index] = { productId, qty: roundQty(next[index].qty + qty) };
        return next;
      }
      return [...prev, { productId, qty: roundQty(qty) }];
    });
    try {
      navigator.vibrate?.(12);
    } catch {
      /* some browsers block vibration */
    }
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    setCart((prev) => {
      if (qty <= 0) return prev.filter((line) => line.productId !== productId);
      return prev.map((line) => (line.productId === productId ? { productId, qty: roundQty(qty) } : line));
    });
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const value = useMemo<AppState>(
    () => ({
      ready,
      bootError,
      store,
      user,
      online,
      cart,
      toast,
      showToast,
      setSession: (nextStore, nextUser) => {
        setStore(nextStore);
        setUser(nextUser);
      },
      refreshStore: setStore,
      refreshUser: setUser,
      lock: () => setUser(null),
      addToCart,
      setQty,
      clearCart,
    }),
    [ready, bootError, store, user, online, cart, toast, showToast, addToCart, setQty, clearCart],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const value = useContext(Ctx);
  if (!value) throw new Error('useApp fuera del proveedor');
  return value;
}
