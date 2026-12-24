import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

interface ReducedMotionValue {
  reducedMotion: boolean;
  toggleReducedMotion: () => void;
}

const ReducedMotionContext = createContext<ReducedMotionValue | null>(null);
const STORAGE_KEY = "sv_reduced_motion";

export function ReducedMotionProvider({ children }: { children: ReactNode }) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "true" || saved === "false") return saved === "true";
      return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-reduced-motion", reducedMotion ? "true" : "false");
    try {
      window.localStorage.setItem(STORAGE_KEY, String(reducedMotion));
    } catch {
      // ignore storage errors
    }
  }, [reducedMotion]);

  return (
    <ReducedMotionContext.Provider
      value={{
        reducedMotion,
        toggleReducedMotion: () => setReducedMotion((v) => !v),
      }}
    >
      {children}
    </ReducedMotionContext.Provider>
  );
}

export function useReducedMotion(): ReducedMotionValue {
  const ctx = useContext(ReducedMotionContext);
  if (!ctx) throw new Error("useReducedMotion must be used inside ReducedMotionProvider");
  return ctx;
}
