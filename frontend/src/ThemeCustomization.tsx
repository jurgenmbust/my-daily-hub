import { useState } from "react";
import { paletteDefaults, savePalettes } from "./palette.mjs";
export type Palettes = Partial<
  Record<
    "light" | "dark",
    { accent: string; background: string; focus: string }
  >
>;
export default function ThemeCustomization({
  language,
  username,
  palettes,
  onChange,
  onReset,
}: {
  language: string;
  username: string;
  palettes: Palettes;
  onChange: (p: Palettes) => void;
  onReset: () => void;
}) {
  const es = language === "es",
    [mode, setMode] = useState<"light" | "dark">("light"),
    p = palettes[mode] || paletteDefaults[mode];
  return (
    <section className="theme-customization">
      <h3>{es ? "Colores personalizados" : "Custom colors"}</h3>
      <p>
        {es
          ? "Personaliza cada apariencia. Los fondos, las tarjetas y el texto se combinan automáticamente para mantener la legibilidad."
          : "Customize each appearance. Backgrounds, cards and text are coordinated automatically for readability."}
      </p>
      <label>
        {es ? "Paleta que quieres editar" : "Palette to edit"}
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as "light" | "dark")}
        >
          <option value="light">{es ? "Claro" : "Light"}</option>
          <option value="dark">{es ? "Oscuro" : "Dark"}</option>
        </select>
      </label>
      <p className="muted">
        {es
          ? "Selecciona la misma apariencia arriba para verla aplicada. En modo Sistema, se usa la paleta correspondiente al dispositivo."
          : "Select the same appearance above to preview it. System mode uses the palette matching your device."}
      </p>
      <div className="theme-color-grid">
        {(["accent", "background", "focus"] as const).map((key) => (
          <label key={key}>
            {key === "accent"
              ? es
                ? "Color principal"
                : "Accent color"
              : key === "background"
                ? es
                  ? "Fondo"
                  : "Background"
                : es
                  ? "Resaltado"
                  : "Focus color"}
            <div>
              <input
                type="color"
                value={p[key]}
                onInput={(e) => {
                  const next = {
                    ...palettes,
                    [mode]: { ...p, [key]: e.currentTarget.value },
                  };
                  onChange(next);
                  savePalettes(next, username);
                }}
              />
              <code>{p[key].toUpperCase()}</code>
            </div>
          </label>
        ))}
      </div>
      <button type="button" className="quiet" onClick={onReset}>
        {es ? "Restaurar tema predeterminado" : "Restore default theme"}
      </button>
      <p className="muted">
        {es
          ? "Se guarda para tu cuenta en este navegador. Restaurar recupera los colores originales y la apariencia del sistema; no cambia el idioma."
          : "Saved for your account in this browser. Reset restores original colors and system appearance; it does not change your language."}
      </p>
    </section>
  );
}
