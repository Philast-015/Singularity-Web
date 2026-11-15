/* Named color themes. The actual color tokens live in styles/base.css. */

export const THEMES = [
  { value: "breeze", label: "Breeze" },
  { value: "gruvbox", label: "Gruvbox" },
  { value: "oled", label: "OLED" },
  { value: "monochrome", label: "Monochrome" },
  { value: "midnight", label: "Midnight" },
  { value: "solar", label: "Solar" },
];

export const DEFAULT_THEME = "breeze";

/* Older saved preferences used the previous theme names. */
const LEGACY_THEMES = { dark: "breeze", light: "solar" };

/* Only Solar is a light theme, so the page (and its scrollbars) should follow. */
const LIGHT_THEMES = new Set(["solar"]);

export function normalizeTheme(name) {
  const value = String(name || "").toLowerCase();
  if (THEMES.some((theme) => theme.value === value)) return value;
  return LEGACY_THEMES[value] || DEFAULT_THEME;
}

export function applyTheme(name) {
  const value = normalizeTheme(name);
  document.body.dataset.theme = value;
  document.documentElement.style.colorScheme = LIGHT_THEMES.has(value)
    ? "light"
    : "dark";
  return value;
}
