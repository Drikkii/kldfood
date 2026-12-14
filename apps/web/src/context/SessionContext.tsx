import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CartLine, Fulfillment, Location } from "../types/catalog";
import { cartItemsForApi, cartLineIdentity, mergeCartLine, normalizeCartLines } from "../utils/cart-lines";
import { quoteCart, type CartQuote } from "../api/client";

/** «Цены обновились» (2026-12-14): что подорожало/подешевело и что пропало из меню. */
export type CartPriceNotice = {
  changed: { name: string; label?: string; from: number; to: number }[];
  unavailable: string[];
};

type SessionState = {
  fulfillment: Fulfillment;
  location: Location | null;
  cartsByLocation: Record<string, CartLine[]>;
};

type AddToCartResult = "added" | "need_location";

type SessionContextValue = SessionState & {
  cart: CartLine[];
  setFulfillment: (f: Fulfillment) => void;
  setLocation: (loc: Location | null) => void;
  addToCart: (line: CartLine) => void;
  tryAddToCart: (line: CartLine) => AddToCartResult;
  confirmPendingAdd: (loc: Location) => void;
  locationPromptOpen: boolean;
  cancelPendingAdd: () => void;
  clearCart: () => void;
  removeCartLine: (index: number) => void;
  changeCartLineQuantity: (index: number, delta: number) => void;
  updateCartLine: (index: number, line: CartLine) => void;
  cartTotal: number;
  /** Сверить цены корзины с сервером (цены могли обновиться из iiko). */
  refreshCartPrices: () => Promise<void>;
  /** Применить ответ сервера с актуальными ценами (quote или 409 prices_changed). */
  applyCartQuote: (quote: CartQuote, sentCart: CartLine[]) => void;
  priceNotice: CartPriceNotice | null;
  dismissPriceNotice: () => void;
};

const SessionContext = createContext<SessionContextValue | null>(null);

const STORAGE_KEY = "kldfood_session_v1";

type StoredSession = Partial<SessionState> & {
  cart?: CartLine[];
};

function defaultSession(): SessionState {
  return { fulfillment: "pickup", location: null, cartsByLocation: {} };
}

function cartForLocation(state: SessionState, locationId: string): CartLine[] {
  return normalizeCartLines(state.cartsByLocation[locationId]);
}

function withCartForLocation(
  state: SessionState,
  locationId: string,
  cart: CartLine[],
): SessionState {
  return {
    ...state,
    cartsByLocation: {
      ...state.cartsByLocation,
      [locationId]: cart,
    },
  };
}

function addLineForLocation(
  prev: SessionState,
  locationId: string,
  line: CartLine,
): SessionState {
  return withCartForLocation(
    prev,
    locationId,
    mergeCartLine(cartForLocation(prev, locationId), line),
  );
}

function loadSession(): SessionState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSession();

    const parsed = JSON.parse(raw) as StoredSession;
    const cartsByLocation = { ...(parsed.cartsByLocation ?? {}) };

    if (parsed.cart?.length && parsed.location?.id && !cartsByLocation[parsed.location.id]?.length) {
      cartsByLocation[parsed.location.id] = normalizeCartLines(parsed.cart);
    }

    for (const [locationId, cart] of Object.entries(cartsByLocation)) {
      cartsByLocation[locationId] = normalizeCartLines(cart);
    }

    return {
      fulfillment: parsed.fulfillment ?? "pickup",
      location: parsed.location ?? null,
      cartsByLocation,
    };
  } catch {
    return defaultSession();
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>(() => loadSession());
  const [locationPromptOpen, setLocationPromptOpen] = useState(false);
  const pendingLineRef = useRef<CartLine | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const persist = useCallback((next: SessionState | ((prev: SessionState) => SessionState)) => {
    setState((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(resolved));
      stateRef.current = resolved;
      return resolved;
    });
  }, []);

  const cart = useMemo(() => {
    if (!state.location) return [];
    return cartForLocation(state, state.location.id);
  }, [state.location, state.cartsByLocation]);

  const setFulfillment = useCallback(
    (fulfillment: Fulfillment) => {
      persist((prev) => ({ ...prev, fulfillment }));
    },
    [persist],
  );

  const setLocation = useCallback(
    (loc: Location | null) => {
      persist((prev) => {
        const fromId = prev.location?.id;
        let next: SessionState = { ...prev, location: loc };

        if (loc && fromId && fromId !== loc.id) {
          const movingCart = cartForLocation(prev, fromId);
          if (movingCart.length > 0) {
            let merged = cartForLocation(prev, loc.id);
            for (const line of movingCart) {
              merged = mergeCartLine(merged, line);
            }
            next = withCartForLocation(next, fromId, []);
            next = withCartForLocation(next, loc.id, merged);
          }
        }

        if (loc && pendingLineRef.current) {
          next = addLineForLocation(next, loc.id, pendingLineRef.current);
          pendingLineRef.current = null;
        }
        return next;
      });
      if (loc) {
        setLocationPromptOpen(false);
      }
    },
    [persist],
  );

  const addToCart = useCallback(
    (line: CartLine) => {
      const loc = stateRef.current.location;
      if (!loc) return;
      persist((prev) => {
        if (!prev.location) return prev;
        return addLineForLocation(prev, prev.location.id, line);
      });
    },
    [persist],
  );

  const tryAddToCart = useCallback(
    (line: CartLine): AddToCartResult => {
      const loc = stateRef.current.location;
      if (loc) {
        persist((prev) => addLineForLocation(prev, loc.id, line));
        setLocationPromptOpen(false);
        pendingLineRef.current = null;
        return "added";
      }

      pendingLineRef.current = line;
      setLocationPromptOpen(true);
      return "need_location";
    },
    [persist],
  );

  const cancelPendingAdd = useCallback(() => {
    pendingLineRef.current = null;
    setLocationPromptOpen(false);
  }, []);

  const confirmPendingAdd = useCallback(
    (loc: Location) => {
      persist((prev) => {
        const pending = pendingLineRef.current;
        pendingLineRef.current = null;
        let next: SessionState = { ...prev, location: loc };
        if (pending) {
          next = addLineForLocation(next, loc.id, pending);
        }
        return next;
      });
      setLocationPromptOpen(false);
    },
    [persist],
  );

  const clearCart = useCallback(() => {
    persist((prev) => {
      if (!prev.location) return prev;
      return withCartForLocation(prev, prev.location.id, []);
    });
  }, [persist]);

  const removeCartLine = useCallback(
    (index: number) => {
      persist((prev) => {
        if (!prev.location) return prev;
        const locationId = prev.location.id;
        const nextCart = cartForLocation(prev, locationId).filter((_, i) => i !== index);
        return withCartForLocation(prev, locationId, nextCart);
      });
    },
    [persist],
  );

  const changeCartLineQuantity = useCallback(
    (index: number, delta: number) => {
      persist((prev) => {
        if (!prev.location) return prev;
        const locationId = prev.location.id;
        const current = cartForLocation(prev, locationId);
        const line = current[index];
        if (!line) return prev;

        const nextQty = line.quantity + delta;
        let nextCart: CartLine[];

        if (nextQty <= 0) {
          nextCart = current.filter((_, i) => i !== index);
        } else {
          nextCart = current.map((item, i) =>
            i === index ? { ...item, quantity: nextQty } : item,
          );
        }

        return withCartForLocation(prev, locationId, nextCart);
      });
    },
    [persist],
  );

  const updateCartLine = useCallback(
    (index: number, line: CartLine) => {
      persist((prev) => {
        if (!prev.location) return prev;
        const locationId = prev.location.id;
        const current = cartForLocation(prev, locationId);
        if (!current[index]) return prev;

        const nextCart = current.map((item, i) => (i === index ? line : item));
        return withCartForLocation(prev, locationId, nextCart);
      });
    },
    [persist],
  );

  const [priceNotice, setPriceNotice] = useState<CartPriceNotice | null>(null);
  const dismissPriceNotice = useCallback(() => setPriceNotice(null), []);

  const applyCartQuote = useCallback(
    (quote: CartQuote, sentCart: CartLine[]) => {
      const s = stateRef.current;
      if (!s.location) return;
      const locationId = s.location.id;
      const current = cartForLocation(s, locationId);
      const notice: CartPriceNotice = { changed: [], unavailable: [] };
      const nextCart = current.map((line, i) => {
        const q = quote.lines?.find((x) => x.index === i);
        const sent = sentCart[i];
        // Корзину успели поменять, пока шёл запрос — эту строку не трогаем.
        if (!q || !sent || cartLineIdentity(sent) !== cartLineIdentity(line)) return line;
        if (!q.ok) {
          notice.unavailable.push(line.variantLabel ? `${line.name} (${line.variantLabel})` : line.name);
          return line;
        }
        if (typeof q.unitPrice === "number" && q.unitPrice !== line.unitPrice) {
          notice.changed.push({ name: line.name, label: line.variantLabel, from: line.unitPrice, to: q.unitPrice });
          return { ...line, unitPrice: q.unitPrice };
        }
        return line;
      });
      if (notice.changed.length) {
        persist((prev) => (prev.location?.id === locationId ? withCartForLocation(prev, locationId, nextCart) : prev));
      }
      // Изменения копятся до «Понятно» (проверка идёт и при открытии сайта, и в корзине, и в оформлении).
      setPriceNotice((prev) => {
        const changed = [...(prev?.changed ?? [])];
        for (const c of notice.changed) {
          const same = changed.findIndex((x) => x.name === c.name && x.label === c.label);
          if (same >= 0) changed[same] = { ...changed[same], to: c.to };
          else changed.push(c);
        }
        const next = { changed: changed.filter((c) => c.from !== c.to), unavailable: notice.unavailable };
        return next.changed.length || next.unavailable.length ? next : null;
      });
    },
    [persist],
  );

  const refreshCartPrices = useCallback(async () => {
    const s = stateRef.current;
    if (!s.location) return;
    const sent = cartForLocation(s, s.location.id);
    if (!sent.length) return;
    try {
      const quote = await quoteCart({ locationId: s.location.id, items: cartItemsForApi(sent) });
      applyCartQuote(quote, sent);
    } catch {
      // Сеть/сервер недоступны — ничего не меняем, при оформлении сервер всё равно проверит сумму.
    }
  }, [applyCartQuote]);

  // При открытии сайта и смене точки — сверить цены сохранённой корзины.
  const locationId = state.location?.id;
  useEffect(() => {
    void refreshCartPrices();
  }, [locationId, refreshCartPrices]);

  const cartTotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
    [cart],
  );

  const value = useMemo(
    () => ({
      ...state,
      cart,
      setFulfillment,
      setLocation,
      addToCart,
      tryAddToCart,
      confirmPendingAdd,
      cancelPendingAdd,
      locationPromptOpen,
      clearCart,
      removeCartLine,
      changeCartLineQuantity,
      updateCartLine,
      cartTotal,
      refreshCartPrices,
      applyCartQuote,
      priceNotice,
      dismissPriceNotice,
    }),
    [
      state,
      cart,
      setFulfillment,
      setLocation,
      addToCart,
      tryAddToCart,
      confirmPendingAdd,
      cancelPendingAdd,
      locationPromptOpen,
      clearCart,
      removeCartLine,
      changeCartLineQuantity,
      updateCartLine,
      cartTotal,
      refreshCartPrices,
      applyCartQuote,
      priceNotice,
      dismissPriceNotice,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession outside provider");
  return ctx;
}
