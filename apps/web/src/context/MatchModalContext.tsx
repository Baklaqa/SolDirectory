import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/** A public-register provider the person wants their request sent to ("Request support from this provider"). */
export interface MatchProvider {
  type: 'ndis' | 'aged_care';
  slug: string;
  name: string;
}

/** What the person was already searching for, so the form does not ask again. They can change it on the form. */
export interface MatchPrefill {
  service?: string;
  location?: string;
  suburb?: string;
  state?: string;
  postcode?: string;
  lat?: string;
  lng?: string;
}

interface MatchModalContextValue {
  isOpen: boolean;
  /** Set only while the form is open for one named provider; null for the usual "Get matched, free" request. */
  provider: MatchProvider | null;
  /** Call with no argument for the general request. Pass `{ provider }` to ask for one specific provider. */
  openMatchModal: (options?: { provider?: MatchProvider; prefill?: MatchPrefill }) => void;
  prefill: MatchPrefill | null;
  closeMatchModal: () => void;
}

const MatchModalContext = createContext<MatchModalContextValue | null>(null);

export function MatchModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [provider, setProvider] = useState<MatchProvider | null>(null);

  const [prefill, setPrefill] = useState<MatchPrefill | null>(null);

  const openMatchModal = useCallback((options?: { provider?: MatchProvider; prefill?: MatchPrefill }) => {
    // Some callers hand this straight to onClick, so only trust a real provider object.
    const p = options && typeof options === 'object' && 'provider' in options ? options.provider : undefined;
    setProvider(p && p.slug && p.name ? p : null);
    setPrefill(options && typeof options === 'object' && 'prefill' in options ? options.prefill ?? null : null);
    setIsOpen(true);
  }, []);
  const closeMatchModal = useCallback(() => { setIsOpen(false); setProvider(null); setPrefill(null); }, []);

  const value = useMemo(() => ({ isOpen, provider, prefill, openMatchModal, closeMatchModal }), [isOpen, provider, prefill, openMatchModal, closeMatchModal]);
  return <MatchModalContext.Provider value={value}>{children}</MatchModalContext.Provider>;
}

export function useMatchModal(): MatchModalContextValue {
  const ctx = useContext(MatchModalContext);
  if (!ctx) throw new Error('useMatchModal must be used within MatchModalProvider');
  return ctx;
}
