import React, { useEffect, useState } from "react";
import { api } from "./api";
export default function LearningHome({ onOpen }: { onOpen: () => void }) {
  const [value, setValue] = useState<{
    completion: number;
    weeklyMinutes: number;
    weeklyGoal: number;
    overdue: number;
  } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api("/learning/statistics")
      .then((v) => {
        if (live) setValue(v);
      })
      .catch(() => {
        if (live) setError("No se pudo cargar el resumen de aprendizaje.");
      });
    return () => {
      live = false;
    };
  }, []);
  return (
    <section
      className="fitness-home learn-home"
      aria-label="Aprendizaje profesional"
    >
      <div>
        <span className="eyebrow">ROADMAP PROFESIONAL</span>
        <h2>Tu siguiente paso profesional</h2>
        {value ? (
          <p>
            {value.completion}% de objetivos · {value.weeklyMinutes}/
            {value.weeklyGoal} min de enfoque esta semana · {value.overdue}{" "}
            repasos pendientes
          </p>
        ) : (
          <p>{error || "Cargando tu avance…"}</p>
        )}
      </div>
      <button onClick={onOpen}>Abrir roadmap →</button>
    </section>
  );
}
