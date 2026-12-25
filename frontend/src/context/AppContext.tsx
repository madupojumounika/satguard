import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import type { AppFoundationState } from '../types/foundation';
import { isWebGLAvailable } from '../utils/webgl';

const AppContext = createContext<AppFoundationState | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const reducedMotion = usePrefersReducedMotion();

  const value = useMemo<AppFoundationState>(
    () => ({
      environment: 'foundation',
      reducedMotion,
      webglSupported: isWebGLAvailable(),
    }),
    [reducedMotion]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppFoundationState {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return ctx;
}
