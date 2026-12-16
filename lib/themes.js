// Light/dark mode. The actual colors live in app/globals.css:
//   - dark (default): navy/slate surfaces, verde de ação + azul de destaque
//   - html.light: azul sobre superfícies claras e frias
// applyMode just toggles the `light`/`dark` class on <html>; the CSS does the rest.

export const MODES = [
  { id: "dark", label: "Escuro", icon: "dark_mode" },
  { id: "light", label: "Claro", icon: "light_mode" },
];

export const DEFAULT_MODE = "dark";

// Paletas de teste do claro (branco + azul claro). "" = a padrão do html.light.
// shortcut: variações lado a lado pro dono escolher; quando escolher, promover a
// vencedora pro html.light em globals.css e apagar isto + o seletor do topo.
export const LIGHT_PALETTES = [
  { id: "", label: "Padrão (cinza frio)", swatch: "#f3f5f9" },
  { id: "ceu", label: "Céu", swatch: "#eef5ff" },
  { id: "gelo", label: "Gelo", swatch: "#f5f9ff" },
  { id: "bebe", label: "Azul bebê", swatch: "#e6f0fd" },
  { id: "branco", label: "Branco + azul", swatch: "#eef4fe" },
  { id: "ciano", label: "Ciano", swatch: "#ecf7fd" },
];

export function applyMode(mode, palette = "") {
  if (typeof document === "undefined") return;
  const m = MODES.some((x) => x.id === mode) ? mode : DEFAULT_MODE;
  const root = document.documentElement;
  root.classList.toggle("light", m === "light");
  root.classList.toggle("dark", m === "dark");
  if (LIGHT_PALETTES.some((x) => x.id && x.id === palette)) root.dataset.palette = palette;
  else delete root.dataset.palette;
}
