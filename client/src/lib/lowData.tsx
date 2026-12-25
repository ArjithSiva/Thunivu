import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

const STORAGE_KEY = 'thunivu-low-data';

interface LowDataContextValue {
  lowData: boolean;
  setLowData: (enabled: boolean) => void;
  toggleLowData: () => void;
}

function getInitialLowData(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'true') return true;
    if (stored === 'false') return false;
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    return Boolean(nav.connection?.saveData);
  } catch {
    return false;
  }
}

const LowDataContext = createContext<LowDataContextValue | null>(null);

export function LowDataProvider({ children }: { children: ReactNode }) {
  const [lowData, setLowDataState] = useState<boolean>(getInitialLowData);

  const setLowData = useCallback((enabled: boolean) => {
    setLowDataState(enabled);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const toggleLowData = useCallback(() => {
    setLowData(!lowData);
  }, [lowData, setLowData]);

  return (
    <LowDataContext.Provider value={{ lowData, setLowData, toggleLowData }}>
      {children}
    </LowDataContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLowData() {
  const ctx = useContext(LowDataContext);
  if (!ctx) throw new Error('useLowData must be used inside LowDataProvider.');
  return ctx;
}
