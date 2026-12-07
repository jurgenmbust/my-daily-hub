import React, { useState } from "react";
import type { Definition, Topic } from "./learningTypes";
export default function LearningContentEditor({
  value,
  topicOnly,
  onChange,
}: {
  value: string;
  topicOnly: boolean;
  onChange: (text: string) => void;
}) {
  const [parent, setParent] = useState(""),
    [name, setName] = useState(""),
    [kind, setKind] = useState("area");
  let parsed: Definition | Topic;
  try {
    parsed = JSON.parse(value);
  } catch {
    return <p>Corrige el JSON para volver a utilizar los campos del editor.</p>;
  }
  const commit = (v: Definition | Topic) =>
    onChange(JSON.stringify(v, null, 2));
  const id = () => crypto.randomUUID();
  if (topicOnly) {
    const t = parsed as Topic;
    const patch = (p: Partial<Topic>) => commit({ ...t, ...p });
    return (
      <div className="learn-card">
        <label>
          Nombre
          <input
            value={t.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <label>
          Descripción
          <textarea
            value={t.description}
            onChange={(e) => patch({ description: e.target.value })}
          />
        </label>
        <div className="learn-grid">
          <label>
            Prioridad (1 máxima – 4 mínima)
            <input
              type="number"
              min="1"
              max="4"
              value={t.priority + 1}
              onChange={(e) => patch({ priority: +e.target.value - 1 })}
            />
          </label>
          <label>
            Tiempo estimado (min)
            <input
              type="number"
              min="5"
              max="10000"
              value={t.estimatedMinutes}
              onChange={(e) => patch({ estimatedMinutes: +e.target.value })}
            />
          </label>
          <label>
            Dificultad (1–5)
            <input
              type="number"
              min="1"
              max="5"
              value={t.difficulty}
              onChange={(e) => patch({ difficulty: +e.target.value })}
            />
          </label>
          <label>
            Orden recomendado
            <input
              type="number"
              value={t.order}
              onChange={(e) => patch({ order: +e.target.value })}
            />
          </label>
          <label>
            Fase (1–6)
            <input
              type="number"
              min="1"
              max="6"
              value={t.phase}
              onChange={(e) => patch({ phase: +e.target.value })}
            />
          </label>
        </div>
        <label>
          <input
            type="checkbox"
            checked={t.archived}
            onChange={(e) => patch({ archived: e.target.checked })}
          />{" "}
          Archivado (conserva el progreso)
        </label>
        <label>
          IDs de requisitos, uno por línea
          <textarea
            value={t.prerequisites.join("\n")}
            onChange={(e) =>
              patch({
                prerequisites: e.target.value.split("\n").filter(Boolean),
              })
            }
          />
        </label>
        <fieldset>
          <legend>Objetivos</legend>
          {t.objectives.map((o, i) => (
            <label key={o.id}>
              Objetivo {i + 1}
              <textarea
                value={o.description}
                onChange={(e) =>
                  patch({
                    objectives: t.objectives.map((x, n) =>
                      n === i ? { ...x, description: e.target.value } : x,
                    ),
                  })
                }
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() =>
              patch({
                objectives: [...t.objectives, { id: id(), description: "" }],
              })
            }
          >
            Añadir objetivo
          </button>
        </fieldset>
        <label>
          Ejercicios (uno por línea)
          <textarea
            value={t.exercises.join("\n")}
            onChange={(e) =>
              patch({ exercises: e.target.value.split("\n").filter(Boolean) })
            }
          />
        </label>
        <label>
          Criterios (uno por línea)
          <textarea
            value={t.assessmentCriteria.join("\n")}
            onChange={(e) =>
              patch({
                assessmentCriteria: e.target.value.split("\n").filter(Boolean),
              })
            }
          />
        </label>
        <fieldset>
          <legend>Recursos</legend>
          {t.resources.map((r, i) => (
            <div className="learn-resource" key={r.id}>
              <label>
                Título
                <input
                  value={r.title}
                  onChange={(e) =>
                    patch({
                      resources: t.resources.map((x, n) =>
                        n === i ? { ...x, title: e.target.value } : x,
                      ),
                    })
                  }
                />
              </label>
              <label>
                URL
                <input
                  type="url"
                  value={r.url}
                  onChange={(e) =>
                    patch({
                      resources: t.resources.map((x, n) =>
                        n === i
                          ? {
                              ...x,
                              url: e.target.value,
                              verification: "pending",
                            }
                          : x,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Descripción
                <textarea
                  value={r.description}
                  onChange={(e) =>
                    patch({
                      resources: t.resources.map((x, n) =>
                        n === i ? { ...x, description: e.target.value } : x,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Tipo
                <select
                  value={r.type}
                  onChange={(e) =>
                    patch({
                      resources: t.resources.map((x, n) =>
                        n === i ? { ...x, type: e.target.value } : x,
                      ),
                    })
                  }
                >
                  {[
                    "official_documentation",
                    "video",
                    "course",
                    "article",
                    "book",
                    "tutorial",
                    "repository",
                    "exercise",
                    "practice_exam",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={r.paid}
                  onChange={(e) =>
                    patch({
                      resources: t.resources.map((x, n) =>
                        n === i ? { ...x, paid: e.target.checked } : x,
                      ),
                    })
                  }
                />{" "}
                De pago
              </label>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              patch({
                resources: [
                  ...t.resources,
                  {
                    id: id(),
                    title: "",
                    url: "",
                    provider: "",
                    description: "",
                    type: "article",
                    paid: false,
                    estimatedMinutes: 30,
                    language: "en",
                    verification: "pending",
                  },
                ],
              })
            }
          >
            Añadir recurso
          </button>
        </fieldset>
      </div>
    );
  }
  const d = parsed as Definition;
  const parents =
    kind === "technology"
      ? d.areas
      : kind === "module"
        ? d.areas.flatMap((a) => a.technologies)
        : kind === "topic"
          ? d.areas.flatMap((a) => a.technologies.flatMap((t) => t.modules))
          : [];
  function add() {
    if (!name.trim()) return;
    const newId = id();
    if (kind === "area")
      d.areas.push({
        id: newId,
        name,
        archived: false,
        technologies: [
          {
            id: id(),
            name: "Nueva tecnología",
            archived: false,
            modules: [
              {
                id: id(),
                name: "Primer módulo",
                archived: false,
                topics: [newTopic(name)],
              },
            ],
          },
        ],
      });
    else if (kind === "technology") {
      const a = d.areas.find((a) => a.id === parent);
      if (!a) return;
      a.technologies.push({
        id: newId,
        name,
        archived: false,
        modules: [
          {
            id: id(),
            name: "Primer módulo",
            archived: false,
            topics: [newTopic(name)],
          },
        ],
      });
    } else if (kind === "module") {
      const t = d.areas
        .flatMap((a) => a.technologies)
        .find((t) => t.id === parent);
      if (!t) return;
      t.modules.push({
        id: newId,
        name,
        archived: false,
        topics: [newTopic(name)],
      });
    } else {
      const m = d.areas
        .flatMap((a) => a.technologies.flatMap((t) => t.modules))
        .find((m) => m.id === parent);
      if (!m) return;
      m.topics.push(newTopic(name));
    }
    commit(d);
    setName("");
  }
  function newTopic(n: string): Topic {
    return {
      id: id(),
      name: n,
      description: "Define el resultado observable de " + n + ".",
      priority: 2,
      difficulty: 2,
      estimatedMinutes: 120,
      phase: 1,
      order: 10000,
      category: "technology",
      archived: false,
      prerequisites: [],
      roles: [],
      tags: [],
      objectives: [
        {
          id: id(),
          description: "Sustituir por un objetivo medible antes de guardar.",
        },
      ],
      resources: [],
      exercises: [
        "Sustituir por un laboratorio con entrada, salida y caso de fallo.",
      ],
      assessmentCriteria: ["Definir qué evidencia confirma el objetivo."],
    };
  }
  return (
    <section className="learn-card">
      <h3>Ampliar la estructura</h3>
      <p>
        Los nuevos elementos se preparan en el editor; completa sus objetivos y
        laboratorios antes de confirmar. Puedes editar nombres y
        archivar/restaurar desde la definición avanzada.
      </p>
      <label>
        Crear
        <select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setParent("");
          }}
        >
          {[
            ["area", "Área"],
            ["technology", "Tecnología"],
            ["module", "Módulo"],
            ["topic", "Tema"],
          ].map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {kind !== "area" && (
        <label>
          Dentro de
          <select value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">Seleccionar ubicación</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Nombre
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button
        type="button"
        disabled={!name.trim() || (kind !== "area" && !parent)}
        onClick={add}
      >
        Preparar elemento en el editor
      </button>
    </section>
  );
}
