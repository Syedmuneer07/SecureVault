import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { themePreference, type Theme } from "../lib/display";

const ThemeContext = createContext<{ theme: Theme; setTheme: (t: Theme) => void; light: boolean } | null>(null);
export const useTheme = () => useContext(ThemeContext)!;

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    try { return themePreference(localStorage.getItem("securevault.theme")); }
    catch { return "dark"; }
  });
  const [systemLight, setSystemLight] = useState(() => matchMedia("(prefers-color-scheme: light)").matches);
  const light = theme === "light" || (theme === "system" && systemLight);
  useLayoutEffect(() => {
    const media = matchMedia("(prefers-color-scheme: light)");
    const update = () => setSystemLight(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    try { localStorage.setItem("securevault.theme", theme); } catch { /* in-memory preference */ }
  }, [theme, light]);
  return <ThemeContext.Provider value={{ theme, setTheme, light }}>{children}</ThemeContext.Provider>;
}
