import { useAppStore } from "@/store/app.store";
import { useEffect } from "react";

/**
 * Client-side color scheme resolution for web with Tailwind class-based dark mode sync.
 */
export function useColorScheme(): "light" | "dark" {
  const themeMode = useAppStore((state) => state.themeMode);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", themeMode === "dark");
    }
  }, [themeMode]);

  if (themeMode === "dark") return "dark";
  return "light";
}
