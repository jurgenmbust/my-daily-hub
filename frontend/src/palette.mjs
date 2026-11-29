export const paletteDefaults = {
  light: { accent: "#244e42", background: "#f6f7f2", focus: "#c49343" },
  dark: { accent: "#a2d3b3", background: "#141c18", focus: "#efc56d" },
};
const hex = (value) =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
export function validPalettes(value) {
  const result = {};
  if (!value || typeof value !== "object") return result;
  for (const mode of ["light", "dark"]) {
    const p = value[mode];
    if (p && hex(p.accent) && hex(p.background) && hex(p.focus))
      result[mode] = {
        accent: p.accent,
        background: p.background,
        focus: p.focus,
      };
  }
  return result;
}
export function savedPalettes(username) {
  if (!username) return {};
  try {
    return validPalettes(
      JSON.parse(localStorage.getItem("hub.palette.user." + username) || "{}"),
    );
  } catch {
    return {};
  }
}
export function savePalettes(value, username) {
  if (!username) return;
  try {
    localStorage.setItem(
      "hub.palette.user." + username,
      JSON.stringify(validPalettes(value)),
    );
  } catch {
    /* The preview still works without storage. */
  }
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function mix(a, b, ratio) {
  return (
    "#" +
    rgb(a)
      .map((x, i) =>
        Math.round(x * (1 - ratio) + rgb(b)[i] * ratio)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function luminance(color) {
  const [r, g, b] = rgb(color).map((n) => {
    const v = n / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function readable(color) {
  return contrast(color, "#ffffff") >= contrast(color, "#000000")
    ? "#ffffff"
    : "#000000";
}
export function paletteTokens(palette) {
  if (
    !palette ||
    !hex(palette.accent) ||
    !hex(palette.background) ||
    !hex(palette.focus)
  )
    return {};
  const bg = palette.background,
    text = readable(bg),
    light = text === "#000000";
  const candidate = mix(bg, "#ffffff", light ? 0.65 : 0.07),
    surface =
      contrast(text, candidate) >= 4.5 ? candidate : mix(bg, "#000000", 0.07);
  // Pull very pale/dark accents toward readable text for links, headings and icons.
  let accent = palette.accent;
  for (
    let n = 0;
    n < 20 && Math.min(contrast(accent, bg), contrast(accent, surface)) < 4.5;
    n++
  )
    accent = mix(accent, text, 0.15);
  if (Math.min(contrast(accent, bg), contrast(accent, surface)) < 4.5)
    accent = text;
  let focus = palette.focus;
  for (let n = 0; n < 20 && contrast(focus, bg) < 3; n++)
    focus = mix(focus, text, 0.15);
  if (contrast(focus, bg) < 3) focus = text;
  const tint = mix(surface, accent, 0.1),
    border = mix(surface, text, 0.22);
  let muted = mix(text, bg, 0.22);
  for (
    let n = 0;
    n < 20 && Math.min(contrast(muted, bg), contrast(muted, surface)) < 4.5;
    n++
  )
    muted = mix(muted, text, 0.15);
  if (Math.min(contrast(muted, bg), contrast(muted, surface)) < 4.5)
    muted = text;
  return {
    "--page": bg,
    "--surface": surface,
    "--text": text,
    "--primary": accent,
    "--button-text": readable(accent),
    "--brand-symbol": readable(accent),
    "--muted": muted,
    "--focus": focus,
    "--border": border,
    "--border-input": mix(surface, text, 0.4),
    "--surface-active": tint,
    "--surface-tint": tint,
    "--avatar": tint,
    "--count-bg": tint,
    "--progress": accent,
    "--quote-bg": tint,
    "--activity-bg": tint,
    "--activity-text": accent,
    "--login-glow": tint,
    "--calendar-text": text,
    "--calendar-badge": tint,
    "--today": accent,
    "--selected-border": accent,
    "--selected": tint,
    "--control-track": bg,
    "--control-selected": tint,
    "--control-text": text,
  };
}
export const paletteProperties = Object.keys(
  paletteTokens(paletteDefaults.light),
);
export function applyPalette(palette) {
  const style = document.documentElement.style;
  if (!style) return;
  for (const key of paletteProperties) style.removeProperty(key);
  for (const [key, value] of Object.entries(paletteTokens(palette)))
    style.setProperty(key, value);
}
