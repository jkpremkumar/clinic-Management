import { createContext, useContext, useMemo, useState } from 'react';

const Ctx = createContext(null);
export const useAiPanel = () => useContext(Ctx);

// The panel lives outside the router, so opening it never changes the current page or its state.
export function AiPanelProvider({ children }) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ open, toggle: () => setOpen((o) => !o), close: () => setOpen(false) }), [open]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
