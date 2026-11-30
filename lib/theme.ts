/** Colour theme. Dark is the default; the choice is kept in a cookie so the server renders the right theme. */
export type Theme = "dark" | "light";

export const THEME_COOKIE = "pdd_theme";

export function parseTheme(value: string | undefined | null): Theme {
  return value === "light" ? "light" : "dark";
}

/** Client only: applies the theme to the page immediately and remembers it for a year. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${THEME_COOKIE}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event("pdd-theme"));
}

export function currentTheme(): Theme {
  return parseTheme(typeof document === "undefined" ? null : document.documentElement.dataset.theme);
}
