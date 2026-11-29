import { useEffect, useState } from "react";
import ReadableData from "./ReadableData";
import { api } from "./api";
import { localDate, shift } from "./schedule.mjs";
import type {
  DailyEntry,
  ExtendedPlan,
  Nutrition,
  Section,
  WellnessValues,
} from "./wellness-types";
import "./wellness.css";

export function PlanGuidance({
  plan,
  language,
}: {
  plan: ExtendedPlan;
  language: string;
}) {
  const es = language === "es";
  const sections = (list?: Section[] | null) =>
    list?.map((s, i) => (
      <details key={i}>
        <summary>{s.title}</summary>
        <ReadableData text={s.text} language={language} />
      </details>
    ));
  return (
    <div className="plan-guidance">
      {plan.strength_clearance_pending && (
        <div className="clearance-note" role="note">
          <strong>
            {es
              ? "Fuerza pendiente de valoración específica"
              : "Strength training pending specific clearance"}
          </strong>
          <p>
            {es
              ? "La agenda y las sesiones usan la rutina temporal. Las rutinas de fuerza se conservan como propuestas pendientes, no se activan por fecha. Tras la valoración, puedes activar la rutina completa si los ejercicios y cargas coinciden con lo autorizado. Si requieren cambios, importa una versión ajustada."
              : "The schedule and sessions use the temporary routine. Strength routines remain pending proposals and never activate by date. After review, you can activate the full routine if its exercises and loads match your clearance. If changes are needed, import an adjusted version."}
          </p>
        </div>
      )}
      {plan.duration_weeks && (
        <p className="muted">
          {es ? "Duración de referencia" : "Reference duration"}:{" "}
          {plan.duration_weeks}{" "}
          {es
            ? "semanas · sin progresión automática"
            : "weeks · no automatic progression"}
        </p>
      )}
      {sections(plan.guidance)}
      {plan.phases?.length ? (
        <details>
          <summary>{es ? "Fases de referencia" : "Reference phases"}</summary>
          {plan.phases.map((p) => (
            <article key={p.start_week}>
              <h4>
                {p.name} · {p.start_week}–{p.end_week}
              </h4>
              <ReadableData text={p.notes} language={language} />
            </article>
          ))}
        </details>
      ) : null}
      {plan.source_document && (
        <details>
          <summary>
            {es ? "Archivo original conservado" : "Preserved original document"}
          </summary>
          <p>
            {es
              ? "Todos los campos del archivo original se conservan con esta versión, incluidos los que no se representan en las tarjetas."
              : "All source fields remain attached to this version, including fields not shown in cards."}
          </p>
          <button
            type="button"
            className="quiet"
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(plan.source_document, null, 2)], {
                  type: "application/json",
                }),
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = "fitness-source.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            {es ? "Descargar original" : "Download source"}
          </button>
        </details>
      )}
    </div>
  );
}
export function NutritionReference({
  nutrition: n,
  language,
}: {
  nutrition: Nutrition;
  language: string;
}) {
  const es = language === "es";
  return (
    <section className="nutrition-reference">
      <h3>{es ? "Alimentación de referencia" : "Nutrition reference"}</h3>
      <p>{n.goal}</p>
      <p className="muted">
        {es
          ? "Valores importados del plan, no consumos registrados ni una prescripción calculada por la app."
          : "Imported plan references, not logged intake or a prescription calculated by the app."}
      </p>
      <div className="nutrition-targets">
        {[
          [es ? "Energía" : "Energy", n.calories, "kcal"],
          [es ? "Proteína" : "Protein", n.protein_grams, "g"],
          [es ? "Grasas" : "Fat", n.fat_grams, "g"],
          [es ? "Fibra" : "Fiber", n.fiber_grams, "g"],
          [es ? "Agua" : "Water", n.water_liters, "L"],
        ].map(([label, value, unit]) => (
          <div key={String(label)}>
            <small>{String(label)}</small>
            <strong>
              {value
                ? `${(value as { min: number }).min}–${(value as { max: number }).max}`
                : "—"}{" "}
              <em>{String(unit)}</em>
            </strong>
          </div>
        ))}
      </div>
      {n.menus?.map((s, i) => (
        <details key={"menu" + i}>
          <summary>{s.title}</summary>
          <ReadableData text={s.text} language={language} />
        </details>
      ))}
      {n.guidance?.map((s, i) => (
        <details key={"guide" + i}>
          <summary>{s.title}</summary>
          <ReadableData text={s.text} language={language} />
        </details>
      ))}
    </section>
  );
}
const fields: {
  key: keyof WellnessValues;
  es: string;
  en: string;
  max: number;
  step?: string;
}[] = [
  {
    key: "calories",
    es: "Energía consumida (kcal)",
    en: "Energy intake (kcal)",
    max: 15000,
  },
  {
    key: "proteinGrams",
    es: "Proteína consumida (g)",
    en: "Protein intake (g)",
    max: 1500,
  },
  {
    key: "fatGrams",
    es: "Grasas consumidas (g)",
    en: "Fat intake (g)",
    max: 1500,
  },
  {
    key: "fiberGrams",
    es: "Fibra consumida (g)",
    en: "Fiber intake (g)",
    max: 300,
  },
  {
    key: "waterLiters",
    es: "Agua consumida (L)",
    en: "Water intake (L)",
    max: 20,
  },
  {
    key: "weightKg",
    es: "Peso corporal (kg)",
    en: "Body weight (kg)",
    max: 600,
  },
  { key: "waistCm", es: "Cintura (cm)", en: "Waist (cm)", max: 400 },
  { key: "hipCm", es: "Cadera (cm)", en: "Hip (cm)", max: 400 },
  { key: "chestCm", es: "Pecho (cm)", en: "Chest (cm)", max: 400 },
  { key: "thighCm", es: "Muslo (cm)", en: "Thigh (cm)", max: 250 },
  { key: "sleepHours", es: "Sueño (horas)", en: "Sleep (hours)", max: 24 },
  {
    key: "energy",
    es: "Energía percibida (0–10)",
    en: "Perceived energy (0–10)",
    max: 10,
    step: "1",
  },
  {
    key: "effort",
    es: "Esfuerzo percibido (0–10)",
    en: "Perceived effort (0–10)",
    max: 10,
    step: "1",
  },
  {
    key: "abdominalPain",
    es: "Dolor abdominal (0–10)",
    en: "Abdominal pain (0–10)",
    max: 10,
    step: "1",
  },
  {
    key: "armPain",
    es: "Dolor de brazo (0–10)",
    en: "Arm pain (0–10)",
    max: 10,
    step: "1",
  },
  {
    key: "cardioMinutes",
    es: "Cardio real (minutos)",
    en: "Actual cardio (minutes)",
    max: 1440,
  },
  {
    key: "cardioSpeedKmh",
    es: "Velocidad de cardio (km/h)",
    en: "Cardio speed (km/h)",
    max: 40,
  },
];
const errors: Record<string, [string, string]> = {
  "wellness.invalidValues": [
    "Revisa los valores: deben estar dentro de sus rangos y las notas no superar 4000 caracteres.",
    "Check the values and keep notes within 4000 characters.",
  ],
  "wellness.invalidDates": [
    "Elige una fecha no futura y un intervalo de hasta 93 días.",
    "Choose a non-future date and a range of up to 93 days.",
  ],
  "wellness.conflict": [
    "El registro cambió. Recarga antes de guardar.",
    "The record changed. Reload before saving.",
  ],
  "wellness.noVersion": [
    "El plan aún no estaba vigente en esa fecha.",
    "No plan version was effective on this date.",
  ],
};
export default function Wellness({
  plans,
  language,
  timezone,
}: {
  plans: {
    id: string;
    versions: {
      id: string;
      effectiveFrom: string;
      document: { plan: ExtendedPlan & { name: string } };
    }[];
  }[];
  language: string;
  timezone: string;
}) {
  const es = language === "es",
    today = localDate(timezone);
  const [planId, setPlanId] = useState(plans[0]?.id || ""),
    [date, setDate] = useState(today),
    [entries, setEntries] = useState<DailyEntry[]>([]),
    [values, setValues] = useState<WellnessValues>({}),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [loadedKey, setLoadedKey] = useState(""),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!plans.some((p) => p.id === planId)) setPlanId(plans[0]?.id || "");
  }, [plans, planId]);
  useEffect(() => {
    let live = true;
    if (!planId) return;
    setLoading(true);
    setLoadedKey("");
    setEntries([]);
    setValues({});
    setRevision(0);
    setSaved(false);
    setError("");
    api(`/fitness/plans/${planId}/daily?from=${shift(date, -28)}&to=${date}`)
      .then((rows: DailyEntry[]) => {
        if (!live) return;
        setEntries(rows);
        setLoadedKey(`${planId}/${date}`);
        const entry = rows.find((e) => e.date === date);
        setValues(entry?.values || {});
        setRevision(entry?.revision || 0);
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [planId, date, refresh]);
  const chosen = plans.find((p) => p.id === planId),
    entry = entries.find((e) => e.date === date);
  const version =
    chosen?.versions.find((v) => v.id === entry?.versionId) ||
    [...(chosen?.versions || [])]
      .filter((v) => v.effectiveFrom <= date)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  const weights = entries
    .filter((e) => e.date >= shift(date, -6) && e.values.weightKg != null)
    .map((e) => e.values.weightKg!);
  if (!plans.length)
    return (
      <div className="fitness-panel">
        {es
          ? "Importa un plan para comenzar el seguimiento."
          : "Import a plan to start tracking."}
      </div>
    );
  return (
    <section className="fitness-panel wellness-panel">
      <h2>{es ? "Alimentación y seguimiento" : "Nutrition & tracking"}</h2>
      <p className="muted">
        {es
          ? "Registra solo lo que conoces. Dejar vacío significa no registrado; cero es un dato real."
          : "Record only what you know. Blank means unrecorded; zero is an actual value."}
      </p>
      <div className="wellness-controls">
        <label>
          {es ? "Plan" : "Plan"}
          <select
            value={planId}
            disabled={busy}
            onChange={(e) => setPlanId(e.target.value)}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.versions[0]?.document.plan.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {es ? "Fecha" : "Date"}
          <input
            type="date"
            value={date}
            max={today}
            disabled={busy}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
        </label>
        <button
          className="quiet"
          type="button"
          disabled={busy || loading}
          onClick={() => setRefresh((n) => n + 1)}
        >
          {es ? "Recargar" : "Reload"}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {errors[error]?.[es ? 0 : 1] || error}
        </p>
      )}
      {saved && (
        <p role="status" className="fitness-notice">
          {es ? "Registro guardado." : "Entry saved."}
        </p>
      )}
      {version?.document.plan.nutrition && (
        <NutritionReference
          nutrition={version.document.plan.nutrition}
          language={language}
        />
      )}
      {!version && (
        <p>
          {es
            ? "El plan aún no estaba vigente en esta fecha."
            : "No version was effective on this date."}
        </p>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (loadedKey !== `${planId}/${date}` || loading || busy) return;
          setBusy(true);
          setError("");
          setSaved(false);
          try {
            const result = await api(
              `/fitness/plans/${planId}/daily/${date}`,
              "PUT",
              { revision, values },
            );
            setRevision(result.revision);
            setEntries((rows) => [
              result,
              ...rows.filter((x) => x.date !== date),
            ]);
            setSaved(true);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset
          disabled={
            busy || loading || !version || loadedKey !== `${planId}/${date}`
          }
        >
          <legend>{es ? "Valores registrados" : "Recorded values"}</legend>
          {[
            {
              es: "Alimentación e hidratación",
              en: "Nutrition and hydration",
              keys: [
                "calories",
                "proteinGrams",
                "fatGrams",
                "fiberGrams",
                "waterLiters",
              ],
            },
            {
              es: "Medidas corporales",
              en: "Body measurements",
              keys: ["weightKg", "waistCm", "hipCm", "chestCm", "thighCm"],
            },
            {
              es: "Bienestar y sensaciones",
              en: "Wellbeing",
              keys: [
                "sleepHours",
                "energy",
                "effort",
                "abdominalPain",
                "armPain",
              ],
            },
            {
              es: "Actividad cardiovascular",
              en: "Cardio activity",
              keys: ["cardioMinutes", "cardioSpeedKmh"],
            },
          ].map((group) => (
            <section
              className="wellness-input-section"
              key={group.en}
              aria-label={es ? group.es : group.en}
            >
              <h3>{es ? group.es : group.en}</h3>
              <div className="wellness-fields">
                {fields
                  .filter((f) => group.keys.includes(f.key))
                  .map((f) => (
                    <label key={f.key}>
                      {es ? f.es : f.en}
                      <input
                        type="number"
                        min={f.key === "weightKg" ? 0.1 : 0}
                        max={f.max}
                        step={f.step || ".1"}
                        inputMode="decimal"
                        value={values[f.key] ?? ""}
                        onChange={(e) =>
                          setValues({
                            ...values,
                            [f.key]:
                              e.target.value === ""
                                ? null
                                : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  ))}
              </div>
            </section>
          ))}
          <label>
            {es
              ? "Comidas, sensaciones y observaciones"
              : "Meals, wellbeing and notes"}
            <textarea
              rows={3}
              maxLength={4000}
              value={values.notes || ""}
              onChange={(e) => setValues({ ...values, notes: e.target.value })}
            />
          </label>
          <button type="submit">
            {busy
              ? es
                ? "Guardando…"
                : "Saving…"
              : es
                ? "Guardar registro"
                : "Save entry"}
          </button>
        </fieldset>
      </form>
      <section className="wellness-history">
        <h3>{es ? "Últimos registros" : "Recent entries"}</h3>
        <p>
          {es
            ? "Promedio de peso de los últimos 7 días registrados"
            : "Weight average from recorded values in the last 7 days"}
          :{" "}
          <strong>
            {weights.length
              ? (weights.reduce((a, b) => a + b, 0) / weights.length).toFixed(
                  1,
                ) + " kg"
              : "—"}
          </strong>{" "}
          · {weights.length} {es ? "mediciones" : "measurements"}
        </p>
        {entries.map((e) => (
          <details key={e.id}>
            <summary>
              {new Intl.DateTimeFormat(es ? "es-CR" : "en-US", {
                dateStyle: "medium",
                timeZone: "UTC",
              }).format(new Date(e.date + "T12:00:00Z"))}{" "}
              ·{" "}
              {e.values.weightKg != null
                ? `${e.values.weightKg} kg`
                : es
                  ? "Sin peso registrado"
                  : "No weight recorded"}
            </summary>
            <dl>
              {fields
                .filter((f) => e.values[f.key] != null)
                .map((f) => (
                  <div key={f.key}>
                    <dt>{es ? f.es : f.en}</dt>
                    <dd>
                      {typeof e.values[f.key] === "number"
                        ? new Intl.NumberFormat(es ? "es-CR" : "en-US").format(
                            e.values[f.key] as number,
                          )
                        : e.values[f.key]}
                    </dd>
                  </div>
                ))}
            </dl>
            <ReadableData text={e.values.notes} language={language} />
            <button
              className="quiet"
              type="button"
              onClick={() => setDate(e.date)}
            >
              {es ? "Editar este día" : "Edit this day"}
            </button>
          </details>
        ))}
      </section>
    </section>
  );
}
