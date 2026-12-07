/**
 * theme.js — applies the theme named in data/config.json.
 * Themes are defined as [data-theme="..."] blocks in assets/css/themes.css.
 */

export function applyTheme(name = 'dark') {
  document.documentElement.dataset.theme = name;
}
