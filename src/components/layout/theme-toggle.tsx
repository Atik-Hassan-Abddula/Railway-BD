"use client";

import { THEME_STORAGE_KEY, isTheme, nextTheme } from "@/lib/theme";
import { MoonIcon, SunIcon } from "@/components/ui/icons";

/**
 * Navbar theme control. The DOM attribute is the single source of truth, so
 * there is no second React theme state to drift from the pre-hydration script.
 */
export function ThemeToggle() {
  function handleToggle() {
    const root = document.documentElement;
    const current = isTheme(root.dataset.theme) ? root.dataset.theme : "dark";
    const next = nextTheme(current);

    root.dataset.theme = next;
    root.style.colorScheme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Private mode / disabled storage: the theme still applies for this page.
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label="Switch between dark and light theme"
      title="Switch between dark and light theme"
      className="rounded-lg p-2 text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
    >
      <SunIcon className="theme-icon-light h-4 w-4" />
      <MoonIcon className="theme-icon-dark h-4 w-4" />
    </button>
  );
}
