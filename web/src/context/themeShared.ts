import { createContext } from 'react'

export type ThemeMode = 'light' | 'dark'

export interface ThemeState {
  theme: ThemeMode
  toggleTheme: () => void
  setTheme: (mode: ThemeMode) => void
}

export const ThemeContext = createContext<ThemeState | null>(null)
