import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
export default function PlanTabs({
  language,
  general,
  nutrition,
  routine,
  initialTab = 0,
}: {
  language: string;
  general: ReactNode;
  nutrition: ReactNode;
  routine: ReactNode;
  initialTab?: number;
}) {
  const [active, setActive] = useState(initialTab),
    id = useId(),
    refs = useRef<(HTMLButtonElement | null)[]>([]);
  const labels =
    language === "es"
      ? ["Información general", "Alimentación", "Rutina"]
      : ["General information", "Nutrition", "Routine"];
  return (
    <div className="plan-sections">
      <div
        role="tablist"
        aria-label={language === "es" ? "Secciones del plan" : "Plan sections"}
        className="plan-tabs"
      >
        {labels.map((label, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-controls={`${id}-panel-${i}`}
            aria-selected={active === i}
            tabIndex={active === i ? 0 : -1}
            ref={(node) => {
              refs.current[i] = node;
            }}
            onClick={() => setActive(i)}
            onKeyDown={(e) => {
              const next =
                e.key === "ArrowRight"
                  ? (i + 1) % 3
                  : e.key === "ArrowLeft"
                    ? (i + 2) % 3
                    : e.key === "Home"
                      ? 0
                      : e.key === "End"
                        ? 2
                        : null;
              if (next !== null) {
                e.preventDefault();
                setActive(next);
                refs.current[next]?.focus();
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {[general, nutrition, routine].map((content, i) => (
        <div
          key={i}
          role="tabpanel"
          id={`${id}-panel-${i}`}
          aria-labelledby={`${id}-tab-${i}`}
          hidden={active !== i}
          tabIndex={0}
          className="plan-tab-panel"
        >
          {content}
        </div>
      ))}
    </div>
  );
}
