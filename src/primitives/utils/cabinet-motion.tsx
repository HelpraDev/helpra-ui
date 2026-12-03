import { createContext, useContext } from "react";
import type { ReactNode } from "react";

export interface CabinetMotionContextValue {
  readonly enabled: boolean;
}

const CabinetMotionContext = createContext<CabinetMotionContextValue | null>(null);
export const CabinetStageContext = createContext<boolean>(false);

export interface CabinetMotionProviderProps {
  readonly children: ReactNode;
  readonly enabled?: boolean | undefined;
}

export function CabinetMotionProvider({ children, enabled = true }: CabinetMotionProviderProps) {
  return (
    <CabinetMotionContext.Provider value={enabled ? { enabled: true } : null}>
      {children}
    </CabinetMotionContext.Provider>
  );
}

export function useCabinetMotion(): CabinetMotionContextValue | null {
  return useContext(CabinetMotionContext);
}
