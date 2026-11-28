import { createContext, useContext, useState, type ReactNode } from 'react'

interface LayoutState {
  sidebarCollapsed: boolean
  mobileOpen: boolean
  setSidebarCollapsed: (v: boolean) => void
  setMobileOpen: (v: boolean) => void
  toggleMobileOpen: () => void
  toggleSidebar: () => void
}

const LayoutContext = createContext<LayoutState | null>(null)

export function LayoutProvider({ children }: { children: ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <LayoutContext.Provider
      value={{
        sidebarCollapsed,
        mobileOpen,
        setSidebarCollapsed,
        setMobileOpen,
        toggleMobileOpen: () => setMobileOpen((o) => !o),
        toggleSidebar: () => setSidebarCollapsed((c) => !c),
      }}
    >
      {children}
    </LayoutContext.Provider>
  )
}

export function useLayout() {
  const ctx = useContext(LayoutContext)
  if (!ctx) throw new Error('useLayout outside provider')
  return ctx
}
