import React, { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import {
  categories,
  completion,
  download,
  emptyArtifact,
  emptyProgress,
  experiences,
  flatten,
  phases,
  safeLink,
  statuses,
} from "./learningTypes";
import type {
  Artifact,
  Configuration,
  Definition,
  Entry,
  Evidence,
  LearningData,
  Progress,
  Question,
  Session,
  Stats,
  Topic,
} from "./learningTypes";
import "./learning.css";
import LearningContentEditor from "./LearningContentEditor";

function Link({ url, children }: { url: string; children: React.ReactNode }) {
  const safe = safeLink(url);
  return safe ? (
    <a href={safe} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  ) : (
    <span>{children} · enlace pendiente</span>
  );
}
function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  children: React.ReactNode;
}) {
  return (
    <label className="learn-check">
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{children}</span>
    </label>
  );
}
const toggle = (values: string[], id: string) =>
  values.includes(id) ? values.filter((x) => x !== id) : [...values, id];
function EvidenceEditor({
  value,
  onChange,
}: {
  value: Evidence[];
  onChange: (e: Evidence[]) => void;
}) {
  return (
    <fieldset>
      <legend>Evidencia de aprendizaje</legend>
      {value.map((e, i) => (
        <div className="learn-evidence" key={i}>
          <label>
            Título
            <input
              value={e.title}
              onChange={(x) =>
                onChange(
                  value.map((v, n) =>
                    n === i ? { ...v, title: x.target.value } : v,
                  ),
                )
              }
            />
          </label>
          <label>
            Enlace opcional
            <input
              type="url"
              value={e.url}
              onChange={(x) =>
                onChange(
                  value.map((v, n) =>
                    n === i ? { ...v, url: x.target.value } : v,
                  ),
                )
              }
            />
          </label>
          <label>
            Qué demuestra
            <textarea
              value={e.notes}
              onChange={(x) =>
                onChange(
                  value.map((v, n) =>
                    n === i ? { ...v, notes: x.target.value } : v,
                  ),
                )
              }
            />
          </label>
          <button
            type="button"
            onClick={() => onChange(value.filter((_, n) => n !== i))}
          >
            Quitar evidencia
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          onChange([
            ...value,
            { title: "", url: "", notes: "", kind: "exercise" },
          ])
        }
      >
        ＋ Añadir evidencia
      </button>
    </fieldset>
  );
}
function Bars({
  title,
  rows,
}: {
  title: string;
  rows: { name: string; value: number; max?: number }[];
}) {
  return (
    <section className="learn-card">
      <h3>{title}</h3>
      {rows.map((r, i) => (
        <div className="learn-bar" key={i}>
          <span>{r.name}</span>
          <progress value={r.value} max={r.max || 100} />
          <strong>
            {r.value}
            {r.max ? " min" : "%"}
          </strong>
        </div>
      ))}
    </section>
  );
}
function SessionCard({
  s,
  topic,
  run,
}: {
  s: Session;
  topic?: Topic;
  run: (action: string, value?: object) => Promise<void>;
}) {
  const [notes, setNotes] = useState(s.notes),
    [difficulties, setDifficulties] = useState(s.difficulties),
    [date, setDate] = useState(s.date),
    [manual, setManual] = useState(25),
    [rest, setRest] = useState(0),
    [tick, setTick] = useState(0);
  const [baseline] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const extra = s.activeSince
    ? Math.max(0, Math.floor((Date.now() - baseline) / 1000))
    : 0;
  void tick;
  const focus = s.focusSeconds + (s.activeKind === "focus" ? extra : 0),
    br = s.breakSeconds + (s.activeKind === "break" ? extra : 0),
    closed = ["completed", "skipped"].includes(s.status);
  const action = (a: string, v = {}) =>
    run(a, { notes, difficulties, exercise: s.exercise, ...v });
  return (
    <article className="learn-card">
      <div className="learn-row">
        <h3>{topic?.name || s.topicId}</h3>
        <span className="learn-badge">{statuses[s.status]}</span>
      </div>
      <p>
        {s.date} · {categories[s.category]} · {s.plannedMinutes} min +{" "}
        {s.plannedBreakMinutes} min de descanso
      </p>
      <p aria-live="off">
        <strong>
          {Math.floor(focus / 60)}:{String(focus % 60).padStart(2, "0")}
        </strong>{" "}
        enfoque · {Math.floor(br / 60)} min descanso
      </p>
      {s.exercise && (
        <details>
          <summary>Actividad de la sesión</summary>
          <p>{s.exercise}</p>
        </details>
      )}
      {!closed && (
        <>
          <div className="learn-actions">
            {s.activeSince ? (
              <>
                <button onClick={() => action("pause")}>Pausar</button>
                <button
                  onClick={() =>
                    action(s.activeKind === "break" ? "resume" : "break")
                  }
                >
                  {s.activeKind === "break" ? "Volver a estudiar" : "Descanso"}
                </button>
              </>
            ) : (
              <button onClick={() => action(s.startedAt ? "resume" : "start")}>
                {s.startedAt ? "Reanudar" : "Iniciar"}
              </button>
            )}
            <button onClick={() => action("stop")}>Detener</button>
            <button onClick={() => action("complete")}>Completar sesión</button>
            <button onClick={() => action("skip")}>Omitir</button>
          </div>
          <details>
            <summary>Notas, registro manual y reprogramación</summary>
            <label>
              Notas
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            <label>
              Dificultades
              <textarea
                value={difficulties}
                onChange={(e) => setDifficulties(e.target.value)}
              />
            </label>
            <button onClick={() => action("notes")}>Guardar notas</button>
            <div className="learn-grid">
              <label>
                Enfoque adicional (min)
                <input
                  type="number"
                  min="0"
                  max="720"
                  value={manual}
                  onChange={(e) => setManual(+e.target.value)}
                />
              </label>
              <label>
                Descanso adicional (min)
                <input
                  type="number"
                  min="0"
                  max="180"
                  value={rest}
                  onChange={(e) => setRest(+e.target.value)}
                />
              </label>
            </div>
            <button
              disabled={!!s.activeSince}
              onClick={() =>
                action("manual", { focusMinutes: manual, breakMinutes: rest })
              }
            >
              Registrar tiempo adicional
            </button>
            <label>
              Mover a otra fecha
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <button onClick={() => action("reschedule", { date })}>
              Reprogramar
            </button>
          </details>
        </>
      )}
      {closed && s.notes && <p>{s.notes}</p>}
    </article>
  );
}
function TopicEditor({
  topic,
  p,
  topics,
  save,
  review,
  edit,
  records,
  sessions,
  actualSeconds,
}: {
  topic: Topic;
  p: Progress;
  topics: Topic[];
  save: (v: Progress) => Promise<void>;
  review: (r: string) => Promise<void>;
  edit: (t: Topic) => void;
  records: Entry[];
  sessions: Session[];
  actualSeconds: number;
}) {
  const [draft, setDraft] = useState(p);
  useEffect(() => setDraft(p), [p.topicId, p.revision]);
  const set = (patch: Partial<Progress>) =>
    setDraft((d) => ({ ...d, ...patch }));
  return (
    <article className="learn-card learn-detail">
      <div className="learn-row">
        <h2>{topic.name}</h2>
        <button onClick={() => edit(topic)}>Editar contenido</button>
      </div>
      <p>{topic.description}</p>
      <div className="learn-tags">
        <span>{topic.estimatedMinutes} min estimados</span>
        <span>Fase {topic.phase}</span>
        <span>Dificultad {topic.difficulty}/5</span>
        <span>Prioridad {topic.priority + 1}/4</span>
      </div>
      <p>
        Requisitos:{" "}
        {topic.prerequisites
          .map((id) => topics.find((t) => t.id === id)?.name || id)
          .join(", ") || "Sin requisitos previos"}
      </p>
      <p>Roles: {topic.roles.join(" · ")}</p>
      <p>
        Repaso: {p.nextReview || "Sin programar"} · Último estudio:{" "}
        {p.lastStudied || "Sin sesiones"}
      </p>
      <fieldset>
        <legend>Objetivos medibles</legend>
        {topic.objectives.map((o) => (
          <Check
            key={o.id}
            checked={draft.objectives.includes(o.id)}
            onChange={() => set({ objectives: toggle(draft.objectives, o.id) })}
          >
            {o.description}
          </Check>
        ))}
      </fieldset>
      <div className="learn-grid">
        <label>
          Estado
          <select
            value={draft.status}
            onChange={(e) => set({ status: e.target.value })}
          >
            {Object.entries(statuses)
              .filter(([k]) => k !== "paused")
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
        </label>
        <label>
          Conocimiento confirmado
          <select
            value={draft.knowledge ?? ""}
            onChange={(e) =>
              set({ knowledge: e.target.value === "" ? null : +e.target.value })
            }
          >
            <option value="">Sin evaluar</option>
            {[
              "0 · Sin iniciar",
              "1 · Reconocimiento",
              "2 · Básico",
              "3 · Intermedio",
              "4 · Avanzado",
              "5 · Experto",
            ].map((n, i) => (
              <option key={i} value={i}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tipo de experiencia
          <select
            value={draft.experience}
            onChange={(e) => set({ experience: e.target.value })}
          >
            {Object.entries(experiences).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <h3>Recursos</h3>
      {topic.resources.map((r) => (
        <div className="learn-resource" key={r.id}>
          <Check
            checked={draft.resources.includes(r.id)}
            onChange={() => set({ resources: toggle(draft.resources, r.id) })}
          >
            <Link url={r.url}>{r.title}</Link>
          </Check>
          <p>{r.description}</p>
          <small>
            {r.paid ? "De pago" : "Gratuito"} · {r.language} ·{" "}
            {r.estimatedMinutes} min ·{" "}
            {r.verification === "verified"
              ? "Verificado"
              : r.verification === "entry_point"
                ? "Punto de entrada oficial; revisar sección y versión"
                : "Por verificar"}
          </small>
        </div>
      ))}
      <p>
        Tiempo real registrado en este tema: {Math.round(actualSeconds / 60)}{" "}
        min (enfoque, sin descansos).
      </p>
      <h3>Laboratorios</h3>
      <ol>
        {topic.exercises.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ol>
      <h3>Criterios de evaluación</h3>
      <ul>
        {topic.assessmentCriteria.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
      <label>
        Notas personales
        <textarea
          value={draft.notes}
          maxLength={10000}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </label>
      <EvidenceEditor
        value={draft.evidence}
        onChange={(e) => set({ evidence: e })}
      />
      <Check
        checked={draft.interviewReady}
        onChange={() => set({ interviewReady: !draft.interviewReady })}
      >
        Puedo defender esta habilidad en entrevista (nivel 3+, experiencia y
        evidencia)
      </Check>
      <button className="primary" onClick={() => save(draft)}>
        Guardar evaluación y objetivos
      </button>
      <p className="learn-muted">
        Completar objetivos no cambia tu nivel ni convierte proyectos personales
        en experiencia profesional. Los temas omitidos y archivados no suman al
        denominador.
      </p>
      <h3>Repasar ahora</h3>
      <div className="learn-actions">
        {[
          ["forgot", "Olvidé"],
          ["difficult", "Difícil"],
          ["good", "Bien"],
          ["easy", "Fácil"],
        ].map(([k, v]) => (
          <button key={k} disabled={!p.revision} onClick={() => review(k)}>
            {v}
          </button>
        ))}
      </div>
      <details>
        <summary>Evidencia relacionada e historial</summary>
        {records
          .filter((r) => r.value.topicIds.includes(topic.id))
          .map((r) => (
            <p key={r.kind + r.key}>
              {r.kind} · {r.value.name || r.key} · {r.value.notes}
            </p>
          ))}
        {sessions
          .filter((s) => s.topicId === topic.id)
          .map((s) => (
            <p key={s.id}>
              {s.date} · {Math.round(s.focusSeconds / 60)} min ·{" "}
              {statuses[s.status]}
            </p>
          ))}
      </details>
    </article>
  );
}
function ArtifactForm({
  kind,
  id,
  title,
  milestones,
  entry,
  topicIds,
  save,
}: {
  kind: string;
  id: string;
  title: string;
  milestones?: { id: string; description: string }[];
  entry?: Entry;
  topicIds: string[];
  save: (
    kind: string,
    id: string,
    v: Artifact,
    revision: number,
  ) => Promise<void>;
}) {
  const [v, set] = useState<Artifact>(
    () => entry?.value || { ...emptyArtifact(), topicIds, name: title },
  );
  useEffect(
    () => set(entry?.value || { ...emptyArtifact(), topicIds, name: title }),
    [id, entry?.revision],
  );
  const patch = (p: Partial<Artifact>) => set((x) => ({ ...x, ...p }));
  return (
    <article className="learn-card">
      <h3>{title}</h3>
      <label>
        Estado
        <select
          value={v.status}
          onChange={(e) => patch({ status: e.target.value })}
        >
          {["not_started", "in_progress", "completed", "archived"].map((k) => (
            <option key={k} value={k}>
              {statuses[k] || "Archivado"}
            </option>
          ))}
        </select>
      </label>
      {milestones && (
        <fieldset>
          <legend>
            {kind === "project" ? "Hitos y tareas" : "Dominios preparados"}
          </legend>
          {milestones.map((m) => (
            <Check
              key={m.id}
              checked={v.completed.includes(m.id)}
              onChange={() => patch({ completed: toggle(v.completed, m.id) })}
            >
              {m.description}
            </Check>
          ))}
          <progress value={v.completed.length} max={milestones.length} />
        </fieldset>
      )}
      {kind === "project" ? (
        <>
          <label>
            Repositorio
            <input
              type="url"
              value={v.repositoryUrl}
              onChange={(e) => patch({ repositoryUrl: e.target.value })}
            />
          </label>
          <label>
            Demostración / deploy
            <input
              type="url"
              value={v.deploymentUrl}
              onChange={(e) => patch({ deploymentUrl: e.target.value })}
            />
          </label>
          <label>
            Decisiones de arquitectura
            <textarea
              value={v.architecture}
              onChange={(e) => patch({ architecture: e.target.value })}
            />
          </label>
          <label>
            Lecciones aprendidas
            <textarea
              value={v.lessons}
              onChange={(e) => patch({ lessons: e.target.value })}
            />
          </label>
        </>
      ) : (
        <>
          <div className="learn-grid">
            {[
              ["targetDate", "Fecha objetivo"],
              ["examDate", "Fecha de examen"],
              ["completedOn", "Fecha de obtención"],
              ["expiresOn", "Fecha de vencimiento"],
            ].map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  type="date"
                  value={(v as unknown as Record<string, string>)[k] || ""}
                  onChange={(e) => patch({ [k]: e.target.value || null })}
                />
              </label>
            ))}
          </div>
          <label>
            Enlace de credencial
            <input
              type="url"
              value={v.credentialUrl}
              onChange={(e) => patch({ credentialUrl: e.target.value })}
            />
          </label>
          <label>
            Último simulacro (%)
            <input
              type="number"
              min="0"
              max="100"
              value={v.score ?? ""}
              onChange={(e) =>
                patch({ score: e.target.value === "" ? null : +e.target.value })
              }
            />
          </label>
        </>
      )}
      <label>
        Notas
        <textarea
          value={v.notes}
          onChange={(e) => patch({ notes: e.target.value })}
        />
      </label>
      <EvidenceEditor
        value={v.evidence}
        onChange={(e) => patch({ evidence: e })}
      />
      <button onClick={() => save(kind, id, v, entry?.revision || 0)}>
        Guardar {kind === "project" ? "proyecto" : "certificación"}
      </button>
      <p className="learn-muted">
        Los hitos sirven como evidencia vinculada. No completan temas ni asignan
        dominio automáticamente.
      </p>
    </article>
  );
}
function QuestionPractice({
  q,
  save,
}: {
  q: Question;
  save: (
    kind: string,
    id: string,
    v: Artifact,
    revision: number,
  ) => Promise<unknown>;
}) {
  const [answer, setAnswer] = useState(""),
    [confidence, setConfidence] = useState(0),
    [criteria, setCriteria] = useState(""),
    [started] = useState(Date.now()),
    [seconds, setSeconds] = useState(0),
    [limit, setLimit] = useState(10);
  useEffect(() => {
    const t = setInterval(
      () => setSeconds(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(t);
  }, [started]);
  async function submit() {
    const result = (await save(
      "attempt",
      crypto.randomUUID(),
      {
        ...emptyArtifact(),
        name: q.id,
        topicIds: q.topicIds,
        answer,
        confidence,
        durationSeconds: seconds,
      },
      0,
    )) as { criteria?: string };
    if (result?.criteria) setCriteria(result.criteria);
  }
  return (
    <article className="learn-card">
      <p>
        {q.category} · Dificultad {q.difficulty}/5
      </p>
      <h3>{q.question}</h3>
      <label>
        Tiempo objetivo (min)
        <input
          type="number"
          min="1"
          max="120"
          value={limit}
          onChange={(e) => setLimit(+e.target.value)}
        />
      </label>
      <p role="timer">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")} /{" "}
        {limit} min {seconds >= limit * 60 ? "· Tiempo objetivo alcanzado" : ""}
      </p>
      <label>
        Tu respuesta
        <textarea
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          maxLength={15000}
        />
      </label>
      <label>
        Confianza (0–5)
        <input
          type="number"
          min="0"
          max="5"
          value={confidence}
          onChange={(e) => setConfidence(+e.target.value)}
        />
      </label>
      <button disabled={!answer.trim()} onClick={submit}>
        Guardar intento y revelar criterios
      </button>
      {criteria && (
        <aside className="learn-notice">
          <h4>Criterios de evaluación</h4>
          <p>{criteria}</p>
          <p>
            Evalúa tu respuesta; esta comparación no es una puntuación
            automática de contratación.
          </p>
        </aside>
      )}
    </article>
  );
}
export default function Learning({ onChanged }: { onChanged?: () => void }) {
  const [data, setData] = useState<LearningData | null>(null),
    [stats, setStats] = useState<Stats | null>(null),
    [sessions, setSessions] = useState<Session[]>([]),
    [view, setView] = useState("Resumen"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState(""),
    [search, setSearch] = useState(""),
    [filters, setFilters] = useState<Record<string, string>>({}),
    [listPage, setListPage] = useState(0),
    [editor, setEditor] = useState(""),
    [preview, setPreview] = useState<{
      document: unknown;
      warning: string;
      topics: number;
      archived: number;
    } | null>(null),
    [json, setJson] = useState(""),
    [sessionPage, setSessionPage] = useState(1),
    [sessionTotal, setSessionTotal] = useState(0),
    [attempts, setAttempts] = useState<Entry[]>([]),
    [jobs, setJobs] = useState<
      { id: string; title: string; company: string }[]
    >([]),
    [question, setQuestion] = useState(""),
    [jobId, setJobId] = useState(""),
    [skill, setSkill] = useState(""),
    [required, setRequired] = useState("required"),
    [level, setLevel] = useState(3),
    [requiredNotes, setRequiredNotes] = useState(""),
    [manualTopic, setManualTopic] = useState(""),
    [manualDate, setManualDate] = useState(""),
    [manualMinutes, setManualMinutes] = useState(50),
    [manualBreak, setManualBreak] = useState(10),
    [from, setFrom] = useState("");
  const [topicHistory, setTopicHistory] = useState<Session[]>([]);
  const [topicSeconds, setTopicSeconds] = useState(0);
  useEffect(() => {
    let live = true;
    if (selected)
      api("/learning/sessions?topicId=" + encodeURIComponent(selected))
        .then((r) => {
          if (live) {
            setTopicHistory(r.items);
            setTopicSeconds(r.focusSeconds);
          }
        })
        .catch((e) => setError(e.message));
    return () => {
      live = false;
    };
  }, [selected, data?.revision]);
  async function load() {
    const [d, s, se, activeResponse] = await Promise.all([
      api("/learning"),
      api("/learning/statistics"),
      api("/learning/sessions?page=" + sessionPage),
      api("/learning/active"),
    ]);
    setData(d);
    setStats(s);
    const activeSession = activeResponse.session as Session | null;
    setSessions(
      activeSession && !se.items.some((s: Session) => s.id === activeSession.id)
        ? [activeSession, ...se.items]
        : se.items,
    );
    setSessionTotal(se.total);
    setFrom((f) => f || d.today);
    setManualDate((f) => f || d.today);
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [sessionPage]);
  async function run(fn: () => Promise<unknown>, reload = true) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await fn();
      if (reload) {
        await load();
        onChanged?.();
      }
      setNotice("Guardado.");
      return result;
    } catch (e) {
      setError((e as Error).message);
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (view === "Entrevistas")
      api("/learning/records/attempt")
        .then((x) => setAttempts(x.items))
        .catch((e) => setError(e.message));
    if (view === "Empleo y CV")
      api("/jobs?page=1")
        .then((x) => setJobs(x.items))
        .catch((e) => setError(e.message));
  }, [view]);
  const topics = useMemo(
    () => (data ? flatten(data.content) : []),
    [data?.content],
  );
  const progress = useMemo(
    () => new Map(data?.progress.map((p) => [p.topicId, p])),
    [data?.progress],
  );
  if (!data)
    return (
      <section className="learning">
        <p role="status">{error || "Cargando tu roadmap…"}</p>
        {error && (
          <button onClick={() => load().catch((e) => setError(e.message))}>
            Reintentar
          </button>
        )}
      </section>
    );
  const content = data.content;
  const active = topics.filter((t) => !t.hidden);
  const topic = topics.find((t) => t.id === selected);
  const p = topic ? progress.get(topic.id) || emptyProgress(topic.id) : null;
  const filtered = topics.filter((t) => {
    const pr = progress.get(t.id) || emptyProgress(t.id);
    return (
      (!t.hidden || filters.archived === "yes") &&
      `${t.name} ${t.description} ${t.tags.join(" ")} ${t.objectives.map((o) => o.description).join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!filters.area || t.areaId === filters.area) &&
      (!filters.technology || t.technologyId === filters.technology) &&
      (!filters.phase || String(t.phase) === filters.phase) &&
      (!filters.status || pr.status === filters.status) &&
      (!filters.priority || String(t.priority) === filters.priority) &&
      (!filters.knowledge ||
        String(pr.knowledge ?? -1) === filters.knowledge) &&
      (!filters.experience || pr.experience === filters.experience) &&
      (!filters.role || t.roles.includes(filters.role)) &&
      (!filters.tag || t.tags.includes(filters.tag)) &&
      (!filters.certification ||
        content.certifications
          .find((c) => c.id === filters.certification)
          ?.topicIds.includes(t.id))
    );
  });
  const pick = (t: Topic) => {
    setSelected(t.id);
    setView("Tema");
  };
  const allRecords = data.records;
  const getEntry = (kind: string, id: string) =>
    allRecords.find((r) => r.kind === kind && r.key === id);
  async function artifact(
    kind: string,
    id: string,
    v: Artifact,
    revision: number,
  ) {
    return run(() =>
      api(`/learning/records/${kind}/${id}`, "PUT", { revision, value: v }),
    );
  }
  async function plan(days: number, regenerate = false) {
    await run(() => api("/learning/plan", "POST", { from, days, regenerate }));
  }
  function topicButton(t: Topic) {
    const pr = progress.get(t.id) || emptyProgress(t.id);
    const blocked = t.prerequisites.some(
      (id) => progress.get(id)?.status !== "completed",
    );
    return (
      <button className="learn-topic" key={t.id} onClick={() => pick(t)}>
        <span>
          <strong>{t.name}</strong>
          <small>
            {topics.find((topic) => topic.id === t.id)?.technologyName} ·{" "}
            {t.estimatedMinutes} min · {statuses[pr.status]}
            {blocked ? " · Requisitos pendientes" : ""}
          </small>
        </span>
        <span>{completion([t], data!.progress)}%</span>
      </button>
    );
  }
  function field(label: string, key: string, options: [string, string][]) {
    return (
      <label>
        {label}
        <select
          value={filters[key] || ""}
          onChange={(e) => {
            setFilters((f) => ({ ...f, [key]: e.target.value }));
            setListPage(0);
          }}
        >
          <option value="">Todos</option>
          {options.map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
    );
  }
  async function beginEditor(t?: Topic) {
    const exp = await api("/learning/export?mode=content");
    if (t) {
      setEditor(
        JSON.stringify(
          {
            ...exp.content.areas
              .flatMap(
                (a: { technologies: { modules: { topics: Topic[] }[] }[] }) =>
                  a.technologies.flatMap((te) =>
                    te.modules.flatMap((m) => m.topics),
                  ),
              )
              .find((x: Topic) => x.id === t.id),
            priority: t.priority,
          },
          null,
          2,
        ),
      );
      setNotice(
        "Edición de tema: conserva el id y los ids de objetivos para mantener el progreso.",
      );
    } else setEditor(JSON.stringify(exp.content, null, 2));
    setView(t ? "Editar tema" : "Editar roadmap");
  }
  async function saveEditor() {
    await run(async () => {
      const exp = await api("/learning/export?mode=content");
      let next = JSON.parse(editor);
      if (view === "Editar tema") {
        const existing = exp.content.areas
          .flatMap(
            (a: { technologies: { modules: { topics: Topic[] }[] }[] }) =>
              a.technologies.flatMap((te) =>
                te.modules.flatMap((m) => m.topics),
              ),
          )
          .find((t: Topic) => t.id === next.id);
        if (!existing)
          throw Error("Para crear o renombrar IDs, utiliza Editar roadmap.");
        for (const a of exp.content.areas)
          for (const t of a.technologies)
            for (const m of t.modules)
              m.topics = m.topics.map((t: Topic) =>
                t.id === next.id ? next : t,
              );
        next = exp.content;
      }
      const doc = {
        schemaVersion: "1.0.0",
        mode: "content",
        revision: data!.revision,
        content: next,
      };
      const preview = await api("/learning/import/preview", "POST", doc);
      setJson(JSON.stringify(preview.document, null, 2));
      setPreview(preview);
      setView("Importar / exportar");
    }, false);
  }
  const todaySessions = sessions.filter((s) => s.date === data.today);
  const nextCerts = allRecords.filter(
    (r) =>
      r.kind === "certification" &&
      r.value.targetDate &&
      r.value.status !== "completed",
  );
  return (
    <section className="learning" aria-busy={busy}>
      <header className="learn-header">
        <div>
          <span className="learn-eyebrow">DESARROLLO PROFESIONAL</span>
          <h1>Tu siguiente paso</h1>
          <p>Un plan flexible. Evidencia real. Cada avance, a tu ritmo.</p>
        </div>
        <button onClick={() => run(() => api("/learning/initialize", "POST"))}>
          Preparar mi perfil
        </button>
      </header>
      <nav className="learn-tabs" aria-label="Roadmap">
        {[
          "Resumen",
          "Roadmap",
          "Lista",
          "Kanban",
          "Fases",
          "Planificador",
          "Sesiones",
          "Proyectos",
          "Repasos",
          "Certificaciones",
          "Entrevistas",
          "Empleo y CV",
          "Configuración",
          "Importar / exportar",
        ].map((v) => (
          <button
            key={v}
            className={v === view ? "active" : ""}
            onClick={() => {
              setView(v);
              setSelected("");
            }}
          >
            {v}
          </button>
        ))}
      </nav>
      {error && (
        <p className="learn-notice" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="learn-notice">
          {notice}
        </p>
      )}
      <fieldset disabled={busy} className="learn-body">
        {view === "Resumen" && stats && (
          <>
            <div className="learn-metrics">
              {[
                [stats.completion + "%", "Objetivos completados"],
                [
                  Math.round((stats.weeklyMinutes / 60) * 10) / 10 + " h",
                  "Esta semana / " +
                    Math.round((stats.weeklyGoal / 60) * 10) / 10 +
                    " h de enfoque",
                ],
                [stats.overdue, "Repasos pendientes"],
                [stats.streak + " días", "Racha (últimos 36 días)"],
              ].map(([value, label]) => (
                <article className="learn-card" key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </article>
              ))}
            </div>
            <div className="learn-grid">
              <section className="learn-card">
                <h2>Qué estudiar después</h2>
                <p>
                  {stats.completedObjectives} de {stats.totalObjectives}{" "}
                  objetivos. Conocimiento y experiencia se evalúan por separado.
                </p>
                {stats.recommended
                  .map((id) => topics.find((t) => t.id === id))
                  .filter(Boolean)
                  .map((t) => topicButton(t!))}
              </section>
              <section className="learn-card">
                <h2>Tu plan de hoy</h2>
                {todaySessions.length ? (
                  todaySessions.map((s) => (
                    <p key={s.id}>
                      {topics.find((t) => t.id === s.topicId)?.name} ·{" "}
                      {s.plannedMinutes} min · {statuses[s.status]}
                    </p>
                  ))
                ) : (
                  <p>Aún no hay sesiones planificadas para hoy.</p>
                )}
                <button onClick={() => plan(1)}>Generar plan</button>
                <button onClick={() => setView("Planificador")}>
                  Abrir planificador
                </button>
              </section>
            </div>
            <Bars
              title="Avance por área"
              rows={stats.areas.map((a) => ({
                name: a.name,
                value: a.completion,
              }))}
            />
            <div className="learn-grid">
              <Bars
                title="Últimos 7 días · enfoque real"
                rows={stats.days.slice(-7).map((d) => ({
                  name: d.date,
                  value: d.actual,
                  max: Math.max(1, ...stats.days.map((d) => d.actual)),
                }))}
              />
              <Bars
                title="Últimos 30 días · enfoque real"
                rows={stats.days
                  .slice(-30)
                  .filter((_, i) => i % 5 === 0)
                  .map((d, i) => ({
                    name: `Bloque ${i + 1}`,
                    value: stats.days
                      .slice(-30)
                      .slice(i * 5, i * 5 + 5)
                      .reduce((n, d) => n + d.actual, 0),
                    max: Math.max(1, stats.monthlyMinutes),
                  }))}
              />
            </div>
            <details>
              <summary>Más indicadores</summary>
              <p>
                Este mes: {stats.monthlyMinutes} min de enfoque. Los descansos
                no cuentan como estudio.
              </p>
              <Bars
                title="Planificado frente a real (última semana)"
                rows={stats.days.slice(-7).flatMap((d) => [
                  {
                    name: d.date + " plan",
                    value: d.planned,
                    max: Math.max(1, d.planned, d.actual),
                  },
                  {
                    name: d.date + " real",
                    value: d.actual,
                    max: Math.max(1, d.planned, d.actual),
                  },
                ])}
              />
              <Bars
                title="Conocimiento confirmado"
                rows={stats.knowledge.map((k) => ({
                  name: k.level < 0 ? "Sin evaluar" : "Nivel " + k.level,
                  value: k.count,
                  max: active.length,
                }))}
              />
              <Bars
                title="Objetivos completados acumulados por fecha de cierre de tema"
                rows={stats.days
                  .filter((_, i) => i % 7 === 0)
                  .map((d) => ({
                    name: d.date,
                    value: d.completedObjectives,
                    max: stats.totalObjectives,
                  }))}
              />
              <Bars
                title="Avance por tecnología"
                rows={stats.technologies.map((t) => ({
                  name: t.name,
                  value: t.completion,
                }))}
              />
              <Bars
                title="Avance por fase"
                rows={stats.phases.map((p) => ({
                  name: phases[p.phase - 1],
                  value: p.completion,
                }))}
              />
              <h3>Actividad reciente</h3>
              {stats.recent.map((p) => (
                <p key={p.topicId}>
                  {topics.find((t) => t.id === p.topicId)?.name} ·{" "}
                  {statuses[p.status]} · {p.assessedAt?.slice(0, 10)}
                </p>
              ))}
              <h3>Certificaciones próximas</h3>
              {nextCerts.length ? (
                nextCerts.map((c) => (
                  <p key={c.key}>
                    {content.certifications.find((x) => x.id === c.key)?.name} ·{" "}
                    {c.value.targetDate}
                  </p>
                ))
              ) : (
                <p>Sin fecha de examen programada.</p>
              )}
              <h3>Proyectos en curso</h3>
              {allRecords
                .filter(
                  (r) =>
                    r.kind === "project" && r.value.status === "in_progress",
                )
                .map((r) => (
                  <p key={r.key}>
                    {content.projects.find((x) => x.id === r.key)?.name} ·{" "}
                    {r.value.completed.length} hitos
                  </p>
                ))}
            </details>
          </>
        )}
        {["Lista", "Roadmap", "Kanban", "Fases"].includes(view) && (
          <>
            <div className="learn-row">
              <label className="learn-search">
                Buscar en temas, objetivos y etiquetas
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setListPage(0);
                  }}
                />
              </label>
              <button
                onClick={() => beginEditor().catch((e) => setError(e.message))}
              >
                Editar / crear contenido
              </button>
            </div>
            <details>
              <summary>Filtros · {filtered.length} temas</summary>
              <div className="learn-grid">
                {field(
                  "Área",
                  "area",
                  content.areas.map((a) => [a.id, a.name]),
                )}
                {field(
                  "Tecnología",
                  "technology",
                  content.areas.flatMap((a) =>
                    a.technologies.map(
                      (t) => [t.id, t.name] as [string, string],
                    ),
                  ),
                )}
                {field(
                  "Fase",
                  "phase",
                  phases.map((p, i) => [String(i + 1), p]),
                )}
                {field(
                  "Estado",
                  "status",
                  Object.entries(statuses).filter(([k]) => k !== "paused"),
                )}
                {field(
                  "Prioridad",
                  "priority",
                  [0, 1, 2, 3].map((i) => [String(i), String(i + 1)]),
                )}
                {field(
                  "Conocimiento",
                  "knowledge",
                  [-1, 0, 1, 2, 3, 4, 5].map((i) => [
                    String(i),
                    i < 0 ? "Sin evaluar" : String(i),
                  ]),
                )}
                {field(
                  "Experiencia",
                  "experience",
                  Object.entries(experiences),
                )}
                {field(
                  "Rol",
                  "role",
                  [...new Set(topics.flatMap((t) => t.roles))].map((r) => [
                    r,
                    r,
                  ]),
                )}
                {field(
                  "Certificación",
                  "certification",
                  content.certifications.map((c) => [c.id, c.name]),
                )}
                {field(
                  "Etiqueta",
                  "tag",
                  [...new Set(topics.flatMap((t) => t.tags))].map((r) => [
                    r,
                    r,
                  ]),
                )}
              </div>
              <Check
                checked={filters.archived === "yes"}
                onChange={() =>
                  setFilters((f) => ({
                    ...f,
                    archived: f.archived === "yes" ? "" : "yes",
                  }))
                }
              >
                Mostrar archivados
              </Check>
            </details>
            {view === "Lista" && (
              <>
                <p>
                  {filtered.length} temas · página {listPage + 1}
                </p>
                {filtered
                  .slice(listPage * 30, listPage * 30 + 30)
                  .map(topicButton)}
                <div className="learn-actions">
                  <button
                    disabled={!listPage}
                    onClick={() => setListPage((n) => n - 1)}
                  >
                    Anterior
                  </button>
                  <button
                    disabled={(listPage + 1) * 30 >= filtered.length}
                    onClick={() => setListPage((n) => n + 1)}
                  >
                    Siguiente
                  </button>
                </div>
              </>
            )}
            {view === "Roadmap" &&
              content.areas.map((a) => (
                <details key={a.id} className="learn-card">
                  <summary>
                    {a.name} ·{" "}
                    {completion(
                      filtered.filter((t) => t.areaId === a.id),
                      data.progress,
                    )}
                    %
                  </summary>
                  {a.technologies.map((t) => (
                    <details key={t.id}>
                      <summary>{t.name}</summary>
                      {t.modules.map((m) => (
                        <details key={m.id}>
                          <summary>{m.name}</summary>
                          {filtered
                            .filter((x) => x.moduleId === m.id)
                            .map(topicButton)}
                        </details>
                      ))}
                    </details>
                  ))}
                </details>
              ))}
            {view === "Kanban" && (
              <div className="learn-kanban">
                {Object.entries(statuses)
                  .filter(([k]) => k !== "paused")
                  .map(([key, label]) => (
                    <section className="learn-card" key={key}>
                      <h3>{label}</h3>
                      {filtered
                        .filter(
                          (t) =>
                            (progress.get(t.id)?.status || "not_started") ===
                            key,
                        )
                        .slice(0, 25)
                        .map(topicButton)}
                      <p>
                        {
                          filtered.filter(
                            (t) =>
                              (progress.get(t.id)?.status || "not_started") ===
                              key,
                          ).length
                        }{" "}
                        temas · hasta 25 visibles; usa filtros para afinar.
                      </p>
                    </section>
                  ))}
              </div>
            )}
            {view === "Fases" &&
              phases.map((p, i) => (
                <details className="learn-card" key={p}>
                  <summary>
                    Fase {i + 1} · {p} ·{" "}
                    {completion(
                      filtered.filter((t) => t.phase === i + 1),
                      data.progress,
                    )}
                    %
                  </summary>
                  <p>
                    No es necesario completar toda la fase. Las flechas indican
                    requisitos del tema, no bloqueos por fase.
                  </p>
                  {filtered
                    .filter((t) => t.phase === i + 1)
                    .map((t) => (
                      <div key={t.id}>
                        {t.prerequisites.length > 0 && (
                          <p className="learn-prereq">
                            {t.prerequisites
                              .map(
                                (id) =>
                                  topics.find((x) => x.id === id)?.name || id,
                              )
                              .join(" + ")}{" "}
                            →
                          </p>
                        )}
                        {topicButton(t)}
                      </div>
                    ))}
                </details>
              ))}
          </>
        )}
        {view === "Tema" && topic && p && (
          <TopicEditor
            key={topic.id}
            topic={topic}
            p={p}
            topics={topics}
            records={allRecords}
            sessions={topicHistory}
            actualSeconds={topicSeconds}
            edit={(t) => beginEditor(t).catch((e) => setError(e.message))}
            save={async (v) => {
              await run(() => api("/learning/progress/" + topic.id, "PUT", v));
            }}
            review={async (rating) => {
              await run(() =>
                api("/learning/reviews/" + topic.id, "POST", {
                  revision: p.revision,
                  rating,
                }),
              );
            }}
          />
        )}
        {view === "Planificador" && (
          <>
            <article className="learn-card">
              <h2>Planifica tu semana</h2>
              <p>
                Los bloques combinan enfoque y descanso. Se crean tareas y
                eventos del calendario una sola vez. Las regeneraciones
                conservan sesiones iniciadas, completadas y manuales.
              </p>
              <label>
                Desde
                <input
                  type="date"
                  value={from}
                  min={data.today}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <div className="learn-actions">
                <button onClick={() => plan(1)}>Generar día</button>
                <button onClick={() => plan(7)}>Generar semana</button>
                <button
                  onClick={() => {
                    if (
                      confirm(
                        "¿Reemplazar solo los bloques automáticos no iniciados de los próximos 7 días?",
                      )
                    )
                      plan(7, true);
                  }}
                >
                  Regenerar próximos 7 días
                </button>
              </div>
            </article>
            <article className="learn-card">
              <h3>Añadir sesión manual</h3>
              <label>
                Tema
                <select
                  value={manualTopic}
                  onChange={(e) => setManualTopic(e.target.value)}
                >
                  <option value="">Seleccionar</option>
                  {active.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="learn-grid">
                <label>
                  Fecha
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                  />
                </label>
                <label>
                  Enfoque (min)
                  <input
                    type="number"
                    min="1"
                    max="720"
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(+e.target.value)}
                  />
                </label>
                <label>
                  Descanso (min)
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={manualBreak}
                    onChange={(e) => setManualBreak(+e.target.value)}
                  />
                </label>
              </div>
              <button
                disabled={!manualTopic}
                onClick={() =>
                  run(() =>
                    api("/learning/sessions", "POST", {
                      topicId: manualTopic,
                      date: manualDate,
                      plannedMinutes: manualMinutes,
                      plannedBreakMinutes: manualBreak,
                      category:
                        topics.find((t) => t.id === manualTopic)?.category ||
                        "technology",
                    }),
                  )
                }
              >
                Añadir al plan y calendario
              </button>
            </article>
          </>
        )}
        {["Sesiones", "Planificador"].includes(view) && (
          <>
            <h2>Sesiones y temporizador</h2>
            {sessions.length ? (
              sessions.map((s) => (
                <SessionCard
                  key={s.id + ":" + s.revision}
                  s={s}
                  topic={topics.find((t) => t.id === s.topicId)}
                  run={async (action, value) => {
                    await run(() =>
                      api("/learning/sessions/" + s.id, "PUT", {
                        revision: s.revision,
                        action,
                        ...value,
                      }),
                    );
                  }}
                />
              ))
            ) : (
              <p className="learn-card">
                Aún no hay sesiones. Genera tu primer plan o registra una sesión
                manual.
              </p>
            )}
            <div className="learn-actions">
              <button
                disabled={sessionPage === 1}
                onClick={() => setSessionPage((n) => n - 1)}
              >
                Sesiones anteriores
              </button>
              <span>{sessionTotal} sesiones</span>
              <button
                disabled={sessionPage * 100 >= sessionTotal}
                onClick={() => setSessionPage((n) => n + 1)}
              >
                Más sesiones
              </button>
            </div>
          </>
        )}
        {view === "Proyectos" &&
          content.projects.map((project) => (
            <details className="learn-card" key={project.id}>
              <summary>
                {project.name} ·{" "}
                {getEntry("project", project.id)?.value.completed.length || 0}/
                {project.milestones.length} hitos
              </summary>
              <p>{project.description}</p>
              <p>
                {project.technologies.join(" · ")} ·{" "}
                {project.estimatedMinutes / 60} h estimadas
              </p>
              <ArtifactForm
                kind="project"
                id={project.id}
                title={project.name}
                topicIds={project.topicIds}
                milestones={project.milestones}
                entry={getEntry("project", project.id)}
                save={async (...args) => {
                  await artifact(...args);
                }}
              />
              {project.topicIds
                .map((id) => topics.find((t) => t.id === id))
                .filter(Boolean)
                .map((t) => topicButton(t!))}
            </details>
          ))}
        {view === "Repasos" && (
          <>
            <h2>Tu memoria también se entrena</h2>
            <p>
              Intervalos configurados:{" "}
              {data.configuration.reviewIntervals.join(", ")} días. Los repasos
              se incorporan dentro de la capacidad de estudio.
            </p>
            {data.progress
              .filter((p) => p.nextReview)
              .sort((a, b) => a.nextReview!.localeCompare(b.nextReview!))
              .map((p) => (
                <article className="learn-card" key={p.topicId}>
                  <h3>{topics.find((t) => t.id === p.topicId)?.name}</h3>
                  <p>
                    {p.nextReview}{" "}
                    {p.nextReview! <= data.today ? "· Pendiente" : "· Próximo"}
                  </p>
                  <div className="learn-actions">
                    {[
                      ["forgot", "Olvidé"],
                      ["difficult", "Difícil"],
                      ["good", "Bien"],
                      ["easy", "Fácil"],
                    ].map(([rating, label]) => (
                      <button
                        key={rating}
                        onClick={() =>
                          run(() =>
                            api("/learning/reviews/" + p.topicId, "POST", {
                              revision: p.revision,
                              rating,
                            }),
                          )
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            {!data.progress.some((p) => p.nextReview) && (
              <p>
                No hay repasos programados. Completar los objetivos de un tema
                programa su primera revisión.
              </p>
            )}
          </>
        )}
        {view === "Certificaciones" &&
          content.certifications.map((cert) => (
            <details className="learn-card" key={cert.id}>
              <summary>
                {cert.name} ·{" "}
                {
                  statuses[
                    getEntry("certification", cert.id)?.value.status ||
                      "not_started"
                  ]
                }
              </summary>
              <p>
                {cert.provider} · Código: {cert.examCode || "Por verificar"} ·
                Precio:{" "}
                {cert.price === null
                  ? "Por verificar"
                  : cert.price + " " + cert.currency}
              </p>
              <p>
                {cert.requiresVerification
                  ? "Confirmar nombre, disponibilidad y temario vigentes antes de comprar el examen."
                  : ""}
              </p>
              {cert.officialUrl && (
                <Link url={cert.officialUrl}>Proveedor oficial</Link>
              )}
              <p>
                Preparación temática:{" "}
                {completion(
                  topics.filter((t) => cert.topicIds.includes(t.id)),
                  data.progress,
                )}
                %
              </p>
              <ArtifactForm
                kind="certification"
                id={cert.id}
                title={cert.name}
                topicIds={cert.topicIds}
                milestones={cert.domains.map((d, i) => ({
                  id: "domain-" + i,
                  description: d,
                }))}
                entry={getEntry("certification", cert.id)}
                save={async (...args) => {
                  await artifact(...args);
                }}
              />
              <details>
                <summary>Historial de simulacros</summary>
                {allRecords
                  .filter(
                    (r) =>
                      r.kind === "cert_practice" && r.value.name === cert.id,
                  )
                  .map((r) => (
                    <p key={r.key}>
                      {r.updatedAt.slice(0, 10)} · {r.value.score}% ·{" "}
                      {r.value.notes}
                    </p>
                  ))}
              </details>
              {cert.topicIds
                .map((id) => topics.find((t) => t.id === id))
                .filter(Boolean)
                .map((t) => topicButton(t!))}
            </details>
          ))}
        {view === "Entrevistas" && (
          <>
            <article className="learn-card">
              <h2>Practica antes de ver la respuesta</h2>
              <label>
                Pregunta
                <select
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                >
                  <option value="">Seleccionar pregunta</option>
                  {content.questions.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.category} · {q.question}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={content.questions.length === 0}
                onClick={() =>
                  setQuestion(
                    content.questions[
                      Math.floor(Math.random() * content.questions.length)
                    ].id,
                  )
                }
              >
                Pregunta aleatoria para simulacro
              </button>
            </article>
            {content.questions.find((q) => q.id === question) && (
              <QuestionPractice
                key={question}
                q={content.questions.find((q) => q.id === question)!}
                save={artifact}
              />
            )}
            <details>
              <summary>Intentos recientes (hasta 50)</summary>
              <button
                onClick={() =>
                  api("/learning/records/attempt")
                    .then((x) => setAttempts(x.items))
                    .catch((e) => setError(e.message))
                }
              >
                Actualizar historial
              </button>
              {attempts.map((a) => (
                <article key={a.key} className="learn-card">
                  <h3>
                    {
                      content.questions.find((q) => q.id === a.value.name)
                        ?.question
                    }
                  </h3>
                  <p>
                    {a.updatedAt.slice(0, 10)} · Confianza {a.value.confidence}
                    /5 · Próxima revisión {a.value.nextReview}
                  </p>
                  <p>{a.value.answer}</p>
                </article>
              ))}
            </details>
          </>
        )}
        {view === "Empleo y CV" && (
          <>
            <article className="learn-card">
              <h2>Conecta tus postulaciones con lo que aprendes</h2>
              <p>
                Son datos de tus vacantes registradas, no estadísticas de todo
                el mercado laboral.
              </p>
              <label>
                Postulación
                <select
                  value={jobId}
                  onChange={(e) => setJobId(e.target.value)}
                >
                  <option value="">Seleccionar</option>
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.company} · {j.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tema requerido
                <select
                  value={skill}
                  onChange={(e) => setSkill(e.target.value)}
                >
                  <option value="">Seleccionar</option>
                  {active.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.technologyName} · {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="learn-grid">
                <label>
                  Requisito
                  <select
                    value={required}
                    onChange={(e) => setRequired(e.target.value)}
                  >
                    <option value="required">Obligatorio</option>
                    <option value="preferred">Deseable</option>
                  </select>
                </label>
                <label>
                  Nivel objetivo (0–5)
                  <input
                    type="number"
                    min="0"
                    max="5"
                    value={level}
                    onChange={(e) => setLevel(+e.target.value)}
                  />
                </label>
              </div>
              <label>
                Notas del requisito
                <textarea
                  value={requiredNotes}
                  onChange={(e) => setRequiredNotes(e.target.value)}
                />
              </label>
              <button
                disabled={!skill || !jobId}
                onClick={() =>
                  artifact(
                    "job_skill",
                    jobId + "-" + skill,
                    {
                      ...emptyArtifact(),
                      jobId,
                      topicIds: [skill],
                      requirement: required,
                      requiredLevel: level,
                      notes: requiredNotes,
                    },
                    getEntry("job_skill", jobId + "-" + skill)?.revision || 0,
                  )
                }
              >
                Vincular requisito
              </button>
            </article>
            <h3>Brechas y fortalezas de tus vacantes</h3>
            {jobs.map((j) => {
              const links = allRecords.filter(
                (r) => r.kind === "job_skill" && r.value.jobId === j.id,
              );
              if (!links.length) return null;
              const covered = links.filter((l) =>
                l.value.topicIds.every(
                  (id) =>
                    (progress.get(id)?.knowledge ?? -1) >=
                    l.value.requiredLevel,
                ),
              );
              return (
                <article className="learn-card" key={j.id}>
                  <h3>
                    {j.company} · {j.title}
                  </h3>
                  <p>
                    {covered.length}/{links.length} requisitos evaluados
                    cubiertos ·{" "}
                    {Math.round((covered.length / links.length) * 100)}% de
                    cobertura autoevaluada
                  </p>
                  {links.map((l) => {
                    const t = topics.find((t) => t.id === l.value.topicIds[0]);
                    const p = t && progress.get(t.id);
                    return (
                      <div key={l.key}>
                        {t && topicButton(t)}
                        <p>
                          {l.value.requirement === "required"
                            ? "Obligatorio"
                            : "Deseable"}{" "}
                          · Objetivo {l.value.requiredLevel} · Actual{" "}
                          {p?.knowledge ?? "Sin evaluar"} · {l.value.notes}
                        </p>
                        <button
                          onClick={() => {
                            if (t)
                              beginEditor({ ...t, priority: 0 }).catch((e) =>
                                setError(e.message),
                              );
                          }}
                        >
                          Priorizar en roadmap
                        </button>
                      </div>
                    );
                  })}
                </article>
              );
            })}
            <section className="learn-card">
              <h3>Frecuencia en tus vacantes</h3>
              {[
                ...new Set(
                  allRecords
                    .filter((r) => r.kind === "job_skill")
                    .flatMap((r) => r.value.topicIds),
                ),
              ].map((id) => (
                <p key={id}>
                  {topics.find((t) => t.id === id)?.name} ·{" "}
                  {
                    new Set(
                      allRecords
                        .filter(
                          (r) =>
                            r.kind === "job_skill" &&
                            r.value.topicIds.includes(id),
                        )
                        .map((r) => r.value.jobId),
                    ).size
                  }{" "}
                  vacantes registradas
                </p>
              ))}
            </section>
            <h2>Preparación del CV</h2>
            <p>
              Solo las autoevaluaciones acompañadas de evidencia permiten
              incluir una habilidad como confirmada. Nunca se inventan años de
              experiencia.
            </p>
            <button
              onClick={() =>
                run(
                  async () =>
                    download(
                      "habilidades-confirmadas.json",
                      (await api("/learning/cv")).filter(
                        (x: { classification: string }) =>
                          x.classification !== "not_ready",
                      ),
                    ),
                  false,
                )
              }
            >
              Exportar habilidades con evidencia
            </button>
            {data.progress.map((p) => {
              const t = topics.find((t) => t.id === p.topicId);
              return (
                <article className="learn-card" key={p.topicId}>
                  <h3>{t?.name}</h3>
                  <p>
                    Nivel {p.knowledge ?? "sin evaluar"} ·{" "}
                    {experiences[p.experience]} · Evidencias {p.evidence.length}{" "}
                    ·{" "}
                    {p.interviewReady
                      ? "Preparado para entrevista"
                      : "Preparación pendiente"}
                  </p>
                  <p>
                    Última evaluación:{" "}
                    {p.assessedAt?.slice(0, 10) || "Sin evaluar"}
                  </p>
                  {p.evidence.map((e, i) => (
                    <p key={i}>
                      <Link url={e.url}>{e.title}</Link> · {e.notes}
                    </p>
                  ))}
                  {t && (
                    <button onClick={() => pick(t)}>
                      Evaluar y revisar evidencia
                    </button>
                  )}
                </article>
              );
            })}
          </>
        )}
        {view === "Configuración" && (
          <ConfigForm
            value={data.configuration}
            save={(v) => run(() => api("/learning/configuration", "PUT", v))}
          />
        )}
        {view.startsWith("Editar") && (
          <article className="learn-card">
            <h2>{view}</h2>
            <p>
              Puedes crear áreas, tecnologías, módulos, temas, recursos,
              objetivos, proyectos y preguntas. Conserva los identificadores
              existentes. Archivar conserva el progreso y permite restaurarlo.
            </p>
            <LearningContentEditor
              value={editor}
              topicOnly={view === "Editar tema"}
              onChange={setEditor}
            />
            <details>
              <summary>Definición JSON avanzada</summary>
              <label>
                Definición JSON
                <textarea
                  className="learn-json"
                  spellCheck={false}
                  value={editor}
                  onChange={(e) => setEditor(e.target.value)}
                />
              </label>
            </details>
            <button onClick={saveEditor}>
              Validar y previsualizar cambios
            </button>
          </article>
        )}
        {view === "Importar / exportar" && (
          <>
            <article className="learn-card">
              <h2>Tu roadmap, contigo</h2>
              <p>
                Exporta antes de actualizar. Las importaciones combinan por
                identificador y conservan el historial. Límite 4 MB.
              </p>
              <div className="learn-actions">
                {[
                  ["content", "Contenido"],
                  ["progress", "Progreso"],
                  ["complete", "Copia completa"],
                ].map(([mode, label]) => (
                  <button
                    key={mode}
                    onClick={() =>
                      run(
                        async () =>
                          download(
                            "roadmap-" + mode + ".json",
                            await api("/learning/export?mode=" + mode),
                          ),
                        false,
                      )
                    }
                  >
                    Exportar {label}
                  </button>
                ))}
              </div>
              <label>
                Archivo JSON
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (f.size > 4 * 1024 * 1024) {
                        setError("El archivo supera 4 MB.");
                        return;
                      }
                      setJson(await f.text());
                      setPreview(null);
                    }
                  }}
                />
              </label>
              <label>
                JSON para importar
                <textarea
                  className="learn-json"
                  value={json}
                  onChange={(e) => {
                    setJson(e.target.value);
                    setPreview(null);
                  }}
                />
              </label>
              <button
                onClick={() =>
                  run(async () => {
                    const doc = JSON.parse(json);
                    doc.revision = data.revision;
                    setPreview(
                      await api("/learning/import/preview", "POST", doc),
                    );
                  }, false)
                }
              >
                Previsualizar importación
              </button>
              {preview && (
                <div className="learn-notice">
                  <h3>
                    {preview.topics} temas · {preview.archived} archivados
                  </h3>
                  <p>{preview.warning}</p>
                  <button
                    onClick={() =>
                      run(async () => {
                        await api("/learning/import/confirm", "POST", {
                          ...(preview.document as object),
                          confirm: true,
                        });
                        setPreview(null);
                      })
                    }
                  >
                    Confirmar combinación
                  </button>
                </div>
              )}
            </article>
          </>
        )}
      </fieldset>
    </section>
  );
}
function ConfigForm({
  value,
  save,
}: {
  value: Configuration;
  save: (v: Configuration) => Promise<unknown>;
}) {
  const [c, set] = useState(value),
    [intervals, setIntervals] = useState(value.reviewIntervals.join(","));
  const patch = (p: Partial<Configuration>) => set((v) => ({ ...v, ...p }));
  return (
    <form
      className="learn-card"
      onSubmit={(e) => {
        e.preventDefault();
        save({ ...c, reviewIntervals: intervals.split(",").map(Number) });
      }}
    >
      <h2>Un plan que se adapta a ti</h2>
      <div className="learn-grid">
        <label>
          Horas diarias
          <input
            type="number"
            min="0.25"
            max="12"
            step="0.25"
            value={c.hoursPerDay}
            onChange={(e) => patch({ hoursPerDay: +e.target.value })}
          />
        </label>
        <label>
          Capacidad
          <select
            value={c.capacityMode}
            onChange={(e) => patch({ capacityMode: e.target.value })}
          >
            <option value="elapsed">Tiempo total, con descansos</option>
            <option value="focused">Solo estudio enfocado</option>
          </select>
        </label>
        <label>
          Bloque de enfoque (min)
          <input
            type="number"
            min="5"
            max="120"
            value={c.focusMinutes}
            onChange={(e) => patch({ focusMinutes: +e.target.value })}
          />
        </label>
        <label>
          Descanso (min)
          <input
            type="number"
            min="0"
            max="60"
            value={c.breakMinutes}
            onChange={(e) => patch({ breakMinutes: +e.target.value })}
          />
        </label>
      </div>
      <fieldset>
        <legend>Días de estudio</legend>
        <div className="learn-actions">
          {["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"].map((d, i) => (
            <Check
              key={d}
              checked={c.studyDays.includes(i)}
              onChange={() =>
                patch({
                  studyDays: c.studyDays.includes(i)
                    ? c.studyDays.filter((x) => x !== i)
                    : [...c.studyDays, i],
                })
              }
            >
              {d}
            </Check>
          ))}
        </div>
      </fieldset>
      <p>
        {c.studyDays.length} días por semana ·{" "}
        {c.hoursPerDay * c.studyDays.length} h de capacidad{" "}
        {c.capacityMode === "elapsed" ? "total" : "enfocada"}. Con 4 h totales y
        bloques 50/10 son 200 min de enfoque y 40 de descanso por día.
      </p>
      <fieldset>
        <legend>
          Distribución semanal ·{" "}
          {Object.values(c.allocation).reduce((a, b) => a + b, 0)}%
        </legend>
        <div className="learn-grid">
          {Object.entries(categories).map(([k, v]) => (
            <label key={k}>
              {v} (%)
              <input
                type="number"
                min="0"
                max="100"
                value={c.allocation[k]}
                onChange={(e) =>
                  patch({
                    allocation: { ...c.allocation, [k]: +e.target.value },
                  })
                }
              />
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Intervalos de repaso (días, separados por coma)
        <input
          value={intervals}
          onChange={(e) => setIntervals(e.target.value)}
        />
      </label>
      <div className="learn-grid">
        <label>
          Presupuesto
          <select
            value={c.budget}
            onChange={(e) => patch({ budget: e.target.value })}
          >
            <option value="free">Gratuito</option>
            <option value="mixed">Gratuito y cursos de valor</option>
            <option value="paid">Permitir recursos de pago</option>
          </select>
        </label>
        <label>
          Idioma del contenido
          <select
            value={c.language}
            onChange={(e) => patch({ language: e.target.value })}
          >
            <option value="es">Español</option>
            <option value="en">English</option>
          </select>
        </label>
        <label>
          Terminología técnica
          <input
            value={c.technicalLanguage}
            onChange={(e) => patch({ technicalLanguage: e.target.value })}
          />
        </label>
        <label>
          Duración
          <input
            value={c.duration}
            onChange={(e) => patch({ duration: e.target.value })}
          />
        </label>
        <label>
          Ritmo
          <input
            value={c.pace}
            onChange={(e) => patch({ pace: e.target.value })}
          />
        </label>
      </div>
      <label>
        Roles objetivo (uno por línea)
        <textarea
          value={c.roles.join("\n")}
          onChange={(e) =>
            patch({ roles: e.target.value.split("\n").filter(Boolean) })
          }
        />
      </label>
      <button type="submit">Guardar configuración</button>
    </form>
  );
}
