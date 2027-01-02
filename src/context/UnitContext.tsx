import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { UnitSystem } from '../utils/units';

const STORAGE_KEY = 'openvsp_studio_unit_system_v1';

interface UnitContextValue {
  units: UnitSystem;
  setUnits: (u: UnitSystem) => void;
  toggleUnits: () => void;
}

const UnitContext = createContext<UnitContextValue | null>(null);

export function UnitProvider({ children }: { children: ReactNode }) {
  const [units, setUnitsState] = useState<UnitSystem>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === 'imperial' ? 'imperial' : 'si';
    } catch {
      return 'si';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, units);
    } catch {
      // ignore storage errors
    }
  }, [units]);

  const setUnits = useCallback((u: UnitSystem) => setUnitsState(u), []);
  const toggleUnits = useCallback(
    () => setUnitsState((prev) => (prev === 'si' ? 'imperial' : 'si')),
    []
  );

  return (
    <UnitContext.Provider value={{ units, setUnits, toggleUnits }}>
      {children}
    </UnitContext.Provider>
  );
}

export function useUnits(): UnitContextValue {
  const ctx = useContext(UnitContext);
  if (!ctx) {
    return {
      units: 'si',
      setUnits: () => {},
      toggleUnits: () => {},
    };
  }
  return ctx;
}
