import { describe, expect, it } from "vitest";
import {
  THEME_STORAGE_KEY,
  isTheme,
  nextTheme,
  resolveTheme,
} from "@/lib/theme";

describe("theme resolution", () => {
  it("uses the stored preference when present", () => {
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("dark", true)).toBe("dark");
  });

  it("falls back to the system preference", () => {
    expect(resolveTheme(null, true)).toBe("light");
    expect(resolveTheme(undefined, false)).toBe("dark");
    expect(resolveTheme("unsupported", true)).toBe("light");
  });

  it("toggles between both themes", () => {
    expect(nextTheme("dark")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
  });

  it("recognizes only supported values", () => {
    expect(isTheme("light")).toBe(true);
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("system")).toBe(false);
    expect(isTheme(null)).toBe(false);
  });

  it("keeps a stable storage key", () => {
    expect(THEME_STORAGE_KEY).toBe("railway-theme");
  });
});
