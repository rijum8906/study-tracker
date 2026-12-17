import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "light" | "dark";

export interface ThemeOption {
  id: string;
  name: string;
  mode: ThemeMode;
  /** A small color sample shown in the theme menu. */
  swatch: string;
}

export const THEMES: ThemeOption[] = [
  { id: "light", name: "Violet", mode: "light", swatch: "#5b5bd6" },
  { id: "sand", name: "Sand", mode: "light", swatch: "#b4693a" },
  { id: "mint", name: "Mint", mode: "light", swatch: "#0f9a86" },
  { id: "rose", name: "Rose", mode: "light", swatch: "#d4476f" },
  { id: "dark", name: "Violet", mode: "dark", swatch: "#8b7bf6" },
  { id: "midnight", name: "Midnight", mode: "dark", swatch: "#4f8df7" },
  { id: "forest", name: "Forest", mode: "dark", swatch: "#2fb37a" },
  { id: "plum", name: "Plum", mode: "dark", swatch: "#c05ce8" },
];

export const LIGHT_THEMES = THEMES.filter((t) => t.mode === "light");
export const DARK_THEMES = THEMES.filter((t) => t.mode === "dark");

export function getTheme(id: string): ThemeOption {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** Set the theme on the document root so the CSS variables apply. */
export function applyTheme(id: string): void {
  if (typeof document === "undefined") return;
  const theme = getTheme(id);
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.classList.toggle("dark", theme.mode === "dark");
  root.style.colorScheme = theme.mode;
}

interface ThemeState {
  theme: string;
  setTheme: (theme: string) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: "light",
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: "study-tracker-theme",
    }
  )
);
