/** Shared theme contract for the pre-hydration script and the Navbar toggle. */

export const THEME_STORAGE_KEY = "railway-theme";

export type Theme = "light" | "dark";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

/** Stored preference wins; otherwise follow the operating-system setting. */
export function resolveTheme(stored: unknown, prefersLight: boolean): Theme {
  if (isTheme(stored)) return stored;
  return prefersLight ? "light" : "dark";
}

export function nextTheme(current: Theme): Theme {
  return current === "dark" ? "light" : "dark";
}

/**
 * Runs before the page paints so a stored/system theme never flashes the
 * wrong colours. Kept dependency-free and safe when storage is unavailable.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var key="${THEME_STORAGE_KEY}";var saved=window.localStorage.getItem(key);var prefersLight=window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches;var theme=(saved==="light"||saved==="dark")?saved:(prefersLight?"light":"dark");var root=document.documentElement;root.dataset.theme=theme;root.style.colorScheme=theme;}catch(e){document.documentElement.dataset.theme="dark";}})();`;
