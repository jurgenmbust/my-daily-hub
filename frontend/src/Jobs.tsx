import ReadableData from "./ReadableData";
import { useEffect, useState } from "react";
import { api } from "./api";
import { localDate } from "./schedule.mjs";
import type { Language } from "./i18n.mjs";
import { jobCopy, jobErrors } from "./job-copy";
import "./jobs.css";

type Change = {
  section: string;
  before: string;
  after: string;
  reason: string;
  applied: boolean;
};
type Job = {
  id: string;
  externalId: string;
  title: string;
  company: string;
  url: string;
  location: string;
  description: string;
  status: string;
  cvChanges: Change[];
  notes: string;
  sourceConversation: string;
  followUpOn: string | null;
  revision: number;
  archived: boolean;
};
type Submission = {
  id: string;
  submittedOn: string;
  resumeLabel: string;
  resumeText: string;
  coverLetter: string;
  channel: string;
  notes: string;
  snapshot: Job;
  fileName: string;
  fileHash: string;
  hasFile: boolean;
};
type Summary = Pick<
  Job,
  "id" | "title" | "company" | "location" | "status" | "followUpOn" | "archived"
> & { submissions: number };
type Key = { id: string; name: string; expiresAt: string; revoked: boolean };
const statuses = [
  "saved",
  "preparing",
  "applied",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
];
const emptyJob = (): Job => ({
  id: "",
  externalId:
    "job-" +
    Date.now() +
    "-" +
    Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join(""),
  title: "",
  company: "",
  url: "",
  location: "",
  description: "",
  status: "saved",
  cvChanges: [],
  notes: "",
  sourceConversation: "",
  followUpOn: null,
  revision: 0,
  archived: false,
});
const sample = {
  schemaVersion: 1,
  application: {
    externalId: "empresa-referencia-vacante",
    title: "Software Engineer",
    company: "Empresa de ejemplo",
    url: "",
    location: "",
    description: "Pega aquí la descripción completa de la vacante.",
    status: "preparing",
    cvChanges: [
      {
        section: "Perfil",
        before: "Texto actual",
        after: "Texto propuesto",
        reason: "Por qué este cambio corresponde a la vacante",
        applied: false,
      },
    ],
    notes: "Ejemplo de formato, no es una postulación real.",
    sourceConversation: "",
    followUpOn: null,
  },
};
export default function Jobs({
  language,
  timezone,
}: {
  language: Language;
  timezone: string;
}) {
  const t = (s: string) =>
    language === "es" ? jobCopy[s] || s : jobErrors[s] || s;
  const [items, setItems] = useState<Summary[]>([]),
    [counts, setCounts] = useState<Record<string, number>>({}),
    [total, setTotal] = useState(0);
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [archived, setArchived] = useState(false),
    [page, setPage] = useState(1);
  const [tab, setTab] = useState("applications"),
    [job, setJob] = useState<Job | null>(null),
    [editing, setEditing] = useState(false),
    [submissions, setSubmissions] = useState<Submission[]>([]);
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [refresh, setRefresh] = useState(0);
  const [importing, setImporting] = useState(false),
    [raw, setRaw] = useState(""),
    [preview, setPreview] = useState<{
      document: typeof sample;
      duplicate: boolean;
      existingId: string | null;
    } | null>(null);
  const [sending, setSending] = useState(false),
    [submission, setSubmission] = useState({
      submittedOn: localDate(timezone),
      resumeLabel: "",
      resumeText: "",
      coverLetter: "",
      channel: "",
      notes: "",
    }),
    [file, setFile] = useState<File | null>(null);
  const [keys, setKeys] = useState<Key[]>([]),
    [keyName, setKeyName] = useState("CV ATS"),
    [token, setToken] = useState("");
  useEffect(() => {
    const refreshList = () => {
      if (document.visibilityState === "visible")
        setRefresh((value) => value + 1);
    };
    const timer = window.setInterval(refreshList, 10_000);
    window.addEventListener("focus", refreshList);
    window.addEventListener("online", refreshList);
    document.addEventListener("visibilitychange", refreshList);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshList);
      window.removeEventListener("online", refreshList);
      document.removeEventListener("visibilitychange", refreshList);
    };
  }, []);
  useEffect(() => {
    let live = true;
    if (refresh === 0) setLoading(true);
    const params = new URLSearchParams({
      q: query,
      page: String(page),
      archived: String(archived),
    });
    if (status) params.set("status", status);
    api("/jobs?" + params)
      .then((r) => {
        if (live) {
          setItems(r.items);
          setTotal(r.total);
          setCounts(
            Object.fromEntries(
              r.counts.map((x: { status: string; count: number }) => [
                x.status,
                x.count,
              ]),
            ),
          );
        }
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
  }, [query, status, archived, page, refresh]);
  useEffect(() => {
    if (tab !== "integration") return;
    let live = true;
    api("/jobs/keys")
      .then((r) => {
        if (live) setKeys(r);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [tab, refresh]);
  async function action(fn: () => Promise<void>) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function open(id: string) {
    const r = await api("/jobs/" + id);
    setJob(r.application);
    setSubmissions(r.submissions);
    setEditing(false);
    setSending(false);
    setImporting(false);
  }
  async function save() {
    if (!job) return;
    const r = await api(
      "/jobs" + (job.id ? "/" + job.id : ""),
      job.id ? "PUT" : "POST",
      job,
    );
    await open(job.id || r.id);
    setRefresh((n) => n + 1);
    setNotice("Saved successfully");
  }
  function back() {
    setJob(null);
    setEditing(false);
    setSending(false);
    setFile(null);
    setError("");
  }
  function update(key: keyof Job, value: unknown) {
    setJob((j) => (j ? { ...j, [key]: value } : j));
  }
  async function loadJson(f?: File) {
    if (!f) return;
    if (f.size > 96 * 1024) throw Error("jobs.tooLarge");
    setRaw(await f.text());
    setPreview(null);
  }
  async function fileData(f: File) {
    if (f.size > 2 * 1024 * 1024 || !/\.(pdf|docx)$/i.test(f.name))
      throw Error("jobs.invalidFile");
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1]);
      r.onerror = () => reject(Error("jobs.invalidFile"));
      r.readAsDataURL(f);
    });
  }
  function downloadTemplate() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(sample, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "job-application-v1.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const instructions =
    language === "es"
      ? `Cuando te pida guardar una postulación, prepara JSON con schemaVersion: 1 y application con estos campos: externalId (referencia estable única de la vacante), title, company, url, location, description (oferta completa que te proporcioné), status (saved o preparing), cvChanges (lista de {section,before,after,reason,applied}), notes, sourceConversation (enlace http/https de esta conversación o vacío), followUpOn (YYYY-MM-DD o null). No inventes experiencia ni marques cambios como aplicados sin mi confirmación. No marques una postulación como enviada por analizarla. Usa la misma externalId en reintentos. Si tienes una herramienta conectada al sistema, llama únicamente a POST /api/job-intake con la clave configurada cuando yo lo pida y confirma éxito solo tras recibir la respuesta. Si no la tienes, entrégame el archivo JSON para importar en My Daily Hub; no afirmes haber guardado en la base de datos. No incluyas usuarios, contraseñas ni tokens en el JSON. El registro del CV realmente enviado se hace en la app.`
      : `When I ask to save a job, generate JSON with schemaVersion: 1 and application: externalId (stable unique job reference), title, company, url, location, description (the full supplied job posting), status (saved or preparing), cvChanges (array of {section,before,after,reason,applied}), notes, sourceConversation (this conversation's http/https URL or empty), followUpOn (YYYY-MM-DD or null). Never invent experience or mark suggestions applied without my confirmation. Analysis does not mean I applied. Reuse externalId on retries. Only call POST /api/job-intake using a configured connector when I ask, and only report success after its response. Otherwise give me the JSON file to import in My Daily Hub; do not claim a database write. Do not put user IDs, passwords or tokens in JSON. Record the CV actually submitted in the app.`;
  function Changes({ changes }: { changes: Change[] }) {
    return (
      <div className="job-changes">
        {changes.length ? (
          changes.map((c, i) => (
            <article key={i} className="job-change">
              <div className="job-row">
                <strong>{c.section || t("Section")}</strong>
                <span
                  className={"job-badge " + (c.applied ? "applied" : "saved")}
                >
                  {t(c.applied ? "Applied change" : "Suggestion only")}
                </span>
              </div>
              {c.before && (
                <>
                  <small>{t("Before")}</small>
                  <p className="job-text">{c.before}</p>
                </>
              )}
              <small>{t("Suggested / revised text")}</small>
              <p className="job-text">{c.after}</p>
              {c.reason && (
                <>
                  <small>{t("Reason")}</small>
                  <p className="job-text muted">{c.reason}</p>
                </>
              )}
            </article>
          ))
        ) : (
          <p className="muted">{t("No recommendations yet")}</p>
        )}
      </div>
    );
  }
  return (
    <section className="jobs-module" aria-label={t("Job applications")}>
      {error && (
        <div className="error" role="alert">
          {t(error)}
          <button className="quiet" onClick={() => setError("")}>
            {t("Close")}
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="job-notice">
          {t(notice)}
        </p>
      )}
      {!job && (
        <>
          <div className="job-heading">
            <div>
              <p className="eyebrow">{t("Your next opportunity")}</p>
              <p className="muted">
                {t(
                  "Keep the role, your CV changes and exactly what you sent together.",
                )}
              </p>
            </div>
            <div className="job-actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setImporting(!importing);
                  setPreview(null);
                }}
              >
                {t("Import JSON")}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  setJob(emptyJob());
                  setEditing(true);
                  setSubmissions([]);
                  setImporting(false);
                }}
              >
                {t("New application")}
              </button>
            </div>
          </div>
          <div className="job-stats">
            {[
              ["Total", Object.values(counts).reduce((a, b) => a + b, 0)],
              ["In process", (counts.applied || 0) + (counts.preparing || 0)],
              ["Interviews", counts.interview || 0],
              ["Offers", counts.offer || 0],
            ].map(([label, count]) => (
              <div key={label}>
                <span>{t(String(label))}</span>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
          <div
            className="job-tabs"
            role="group"
            aria-label={t("Job applications")}
          >
            {["applications", "integration"].map((value) => (
              <button
                key={value}
                className={tab === value ? "selected" : "quiet"}
                onClick={() => {
                  setTab(value);
                  setToken("");
                }}
              >
                {t(value === "applications" ? "Applications" : "Integration")}
              </button>
            ))}
          </div>
        </>
      )}
      {importing && !job && (
        <section className="job-panel">
          <h2>{t("Import JSON")}</h2>
          <p className="muted">
            {t(
              "Import creates a record; it never overwrites previous applications.",
            )}
          </p>
          <label>
            {t("Choose a JSON file")}
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(e) => void action(() => loadJson(e.target.files?.[0]))}
            />
          </label>
          <label>
            {t("Paste JSON")}
            <textarea
              rows={6}
              maxLength={98304}
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value);
                setPreview(null);
              }}
            />
          </label>
          <div className="job-actions">
            <button
              disabled={!raw || busy}
              onClick={() =>
                void action(async () => {
                  setPreview(
                    await api("/jobs/import/preview", "POST", JSON.parse(raw)),
                  );
                })
              }
            >
              {t("Preview")}
            </button>
            <button className="quiet" onClick={() => setImporting(false)}>
              {t("Cancel")}
            </button>
          </div>
          {preview && (
            <div className="job-import-preview">
              <h3>{preview.document.application.title}</h3>
              <p>
                {preview.document.application.company} ·{" "}
                {preview.document.application.location}
              </p>
              <ReadableData
                text={preview.document.application.description}
                language={language}
              />
              <Changes changes={preview.document.application.cvChanges} />
              {preview.duplicate ? (
                <p role="status">
                  {t("Already saved")}{" "}
                  <button
                    className="quiet"
                    onClick={() => void action(() => open(preview.existingId!))}
                  >
                    {t("Edit")}
                  </button>
                </p>
              ) : (
                <button
                  disabled={busy}
                  onClick={() =>
                    void action(async () => {
                      const r = await api(
                        "/jobs/import",
                        "POST",
                        preview.document,
                      );
                      await open(r.id);
                      setRaw("");
                      setRefresh((n) => n + 1);
                    })
                  }
                >
                  {t("Confirm import")}
                </button>
              )}
            </div>
          )}
        </section>
      )}
      {!job && tab === "applications" && (
        <>
          <div className="job-filters">
            <label className="job-search">
              <span>{t("Search role or company")}</span>
              <input
                type="search"
                value={query}
                maxLength={200}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label>
              <span>{t("Status")}</span>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">{t("All statuses")}</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {t(s)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t("Applications")}</span>
              <select
                value={String(archived)}
                onChange={(e) => {
                  setArchived(e.target.value === "true");
                  setPage(1);
                }}
              >
                <option value="false">{t("Active")}</option>
                <option value="true">{t("Archived")}</option>
              </select>
            </label>
          </div>
          {loading ? (
            <p role="status">{language === "es" ? "Cargando…" : "Loading…"}</p>
          ) : items.length ? (
            <div className="job-list">
              {items.map((a) => (
                <button
                  key={a.id}
                  className="job-card"
                  onClick={() => void action(() => open(a.id))}
                  disabled={busy}
                >
                  <div className="job-row">
                    <span className="job-company">{a.company}</span>
                    <span className={"job-badge " + a.status}>
                      {t(a.status)}
                    </span>
                  </div>
                  <h2>{a.title}</h2>
                  <p>{a.location}</p>
                  <div className="job-row job-card-footer">
                    <span>
                      {t("Submissions")}: {a.submissions}
                    </span>
                    <span>
                      {a.followUpOn
                        ? `${t("Follow-up date")}: ${a.followUpOn}`
                        : t("No follow-up date")}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="job-empty">
              <span aria-hidden="true">↗</span>
              <h2>
                {t(
                  query || status || archived
                    ? "No matches"
                    : "No applications yet",
                )}
              </h2>
              <p>
                {t(
                  "Save a job or import the comparison from your CV conversation.",
                )}
              </p>
            </div>
          )}
          {total > 30 && (
            <div className="job-actions job-pagination">
              <button
                className="secondary"
                disabled={page === 1 || busy}
                onClick={() => setPage((n) => n - 1)}
              >
                {t("Previous")}
              </button>
              <span>
                {page} / {Math.ceil(total / 30)}
              </span>
              <button
                className="secondary"
                disabled={page * 30 >= total || busy}
                onClick={() => setPage((n) => n + 1)}
              >
                {t("Next")}
              </button>
            </div>
          )}
        </>
      )}
      {job && (
        <>
          <div className="job-row job-detail-top">
            <button className="quiet" disabled={busy} onClick={back}>
              ← {t("Back")}
            </button>
            {job.id && !editing && !sending && (
              <div className="job-actions">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => setEditing(true)}
                >
                  {t("Edit")}
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void action(async () => {
                      await api(`/jobs/${job.id}/archive`, "POST", {
                        revision: job.revision,
                        archived: !job.archived,
                      });
                      await open(job.id);
                      setRefresh((n) => n + 1);
                    })
                  }
                >
                  {t(job.archived ? "Restore" : "Archive")}
                </button>
                {!job.archived && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      setSending(true);
                      setFile(null);
                      setSubmission({
                        submittedOn: localDate(timezone),
                        resumeLabel: "",
                        resumeText: "",
                        coverLetter: "",
                        channel: "",
                        notes: "",
                      });
                    }}
                  >
                    {t("Record a submission")}
                  </button>
                )}
              </div>
            )}
          </div>
          {editing ? (
            <form
              className="job-panel job-edit"
              onSubmit={(e) => {
                e.preventDefault();
                void action(save);
              }}
            >
              <h2>{t(job.id ? "Edit" : "New application")}</h2>
              <div className="job-form-grid">
                {(
                  [
                    ["title", "Job title", 200],
                    ["company", "Company", 200],
                    ["url", "Job link", 2000],
                    ["location", "Location / work mode", 200],
                    ["sourceConversation", "Source conversation link", 2000],
                  ] as const
                ).map(([field, label, max]) => (
                  <label key={field}>
                    {t(label)}
                    <input
                      value={job[field]}
                      maxLength={max}
                      type={
                        field === "url" || field === "sourceConversation"
                          ? "url"
                          : "text"
                      }
                      required={field === "title" || field === "company"}
                      onChange={(e) => update(field, e.target.value)}
                    />
                  </label>
                ))}
                <label>
                  {t("Status")}
                  <select
                    value={job.status}
                    onChange={(e) => update("status", e.target.value)}
                  >
                    {statuses
                      .filter(
                        (s) =>
                          submissions.length > 0 ||
                          ["saved", "preparing"].includes(s),
                      )
                      .map((s) => (
                        <option key={s} value={s}>
                          {t(s)}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {t("Follow-up date")}
                  <input
                    type="date"
                    value={job.followUpOn || ""}
                    onChange={(e) =>
                      update("followUpOn", e.target.value || null)
                    }
                  />
                </label>
              </div>
              <label>
                {t("Full job description")}
                <textarea
                  rows={8}
                  value={job.description}
                  maxLength={40000}
                  onChange={(e) => update("description", e.target.value)}
                />
              </label>
              <h3>{t("CV recommendations")}</h3>
              {job.cvChanges.map((change, index) => (
                <fieldset className="job-change" key={index}>
                  <legend>
                    {t("Section")} {index + 1}
                  </legend>
                  {(
                    [
                      ["section", "Section", 200],
                      ["before", "Before", 3000],
                      ["after", "Suggested / revised text", 3000],
                      ["reason", "Reason", 2000],
                    ] as const
                  ).map(([field, label, max]) => (
                    <label key={field}>
                      {t(label)}
                      <textarea
                        rows={field === "section" ? 1 : 3}
                        value={change[field]}
                        maxLength={max}
                        onChange={(e) =>
                          update(
                            "cvChanges",
                            job.cvChanges.map((c, i) =>
                              i === index
                                ? { ...c, [field]: e.target.value }
                                : c,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                  <div className="job-row">
                    <label className="job-checkbox">
                      <input
                        type="checkbox"
                        checked={change.applied}
                        onChange={(e) =>
                          update(
                            "cvChanges",
                            job.cvChanges.map((c, i) =>
                              i === index
                                ? { ...c, applied: e.target.checked }
                                : c,
                            ),
                          )
                        }
                      />
                      {t("Applied to my CV")}
                    </label>
                    <button
                      type="button"
                      className="quiet"
                      onClick={() =>
                        update(
                          "cvChanges",
                          job.cvChanges.filter((_, i) => i !== index),
                        )
                      }
                    >
                      {t("Remove")}
                    </button>
                  </div>
                </fieldset>
              ))}
              <button
                type="button"
                className="secondary"
                disabled={job.cvChanges.length >= 60}
                onClick={() =>
                  update("cvChanges", [
                    ...job.cvChanges,
                    {
                      section: "",
                      before: "",
                      after: "",
                      reason: "",
                      applied: false,
                    },
                  ])
                }
              >
                + {t("Add recommendation")}
              </button>
              <label>
                {t("Notes")}
                <textarea
                  value={job.notes}
                  maxLength={10000}
                  rows={3}
                  onChange={(e) => update("notes", e.target.value)}
                />
              </label>
              <div className="job-actions">
                <button disabled={busy}>{t(busy ? "Saving…" : "Save")}</button>
                <button
                  type="button"
                  className="quiet"
                  disabled={busy}
                  onClick={() =>
                    job.id ? void action(() => open(job.id)) : back()
                  }
                >
                  {t("Cancel")}
                </button>
              </div>
            </form>
          ) : sending ? (
            <form
              className="job-panel"
              onSubmit={(e) => {
                e.preventDefault();
                void action(async () => {
                  await api(`/jobs/${job.id}/submissions`, "POST", {
                    ...submission,
                    revision: job.revision,
                    fileName: file?.name || null,
                    fileBase64: file ? await fileData(file) : null,
                  });
                  await open(job.id);
                  setFile(null);
                  setRefresh((n) => n + 1);
                });
              }}
            >
              <h2>{t("Record a submission")}</h2>
              <p className="muted">
                {t(
                  "This records a submission you already made. It does not apply to the employer.",
                )}
              </p>
              <div className="job-form-grid">
                <label>
                  {t("Submission date")}
                  <input
                    type="date"
                    required
                    max={localDate(timezone)}
                    value={submission.submittedOn}
                    onChange={(e) =>
                      setSubmission({
                        ...submission,
                        submittedOn: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  {t("CV version / name")}
                  <input
                    required
                    maxLength={200}
                    value={submission.resumeLabel}
                    onChange={(e) =>
                      setSubmission({
                        ...submission,
                        resumeLabel: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  {t("Channel")}
                  <input
                    maxLength={200}
                    value={submission.channel}
                    onChange={(e) =>
                      setSubmission({ ...submission, channel: e.target.value })
                    }
                  />
                </label>
                <label>
                  {t("CV file (PDF or DOCX, up to 2 MB)")}
                  <input
                    type="file"
                    accept=".pdf,.docx"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <p className="muted">
                {t("Record the CV text or attach the actual file you sent.")}
              </p>
              {(
                [
                  ["resumeText", "Exact CV text", 80000],
                  ["coverLetter", "Cover letter / message", 40000],
                  ["notes", "Notes", 10000],
                ] as const
              ).map(([field, label, max]) => (
                <label key={field}>
                  {t(label)}
                  <textarea
                    rows={field === "resumeText" ? 10 : 4}
                    maxLength={max}
                    value={submission[field]}
                    onChange={(e) =>
                      setSubmission({ ...submission, [field]: e.target.value })
                    }
                  />
                </label>
              ))}
              <div className="job-actions">
                <button disabled={busy}>
                  {t(busy ? "Saving…" : "Record submission")}
                </button>
                <button
                  className="quiet"
                  type="button"
                  disabled={busy}
                  onClick={() => setSending(false)}
                >
                  {t("Cancel")}
                </button>
              </div>
            </form>
          ) : (
            <>
              <article className="job-panel">
                <div className="job-row">
                  <span className="job-company">{job.company}</span>
                  <span className={"job-badge " + job.status}>
                    {t(job.status)}
                  </span>
                </div>
                <h2>{job.title}</h2>
                <p className="muted">{job.location}</p>
                <div className="job-actions">
                  {job.url && (
                    <a href={job.url} target="_blank" rel="noreferrer">
                      {t("Open job")} ↗
                    </a>
                  )}
                  {job.sourceConversation && (
                    <a
                      href={job.sourceConversation}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("Open source conversation")} ↗
                    </a>
                  )}
                  {job.followUpOn && (
                    <span>
                      {t("Follow-up date")}: {job.followUpOn}
                    </span>
                  )}
                </div>
                <h3>{t("Full job description")}</h3>
                <ReadableData text={job.description} language={language} />
                <h3>{t("CV recommendations")}</h3>
                <Changes changes={job.cvChanges} />
                {job.notes && (
                  <>
                    <h3>{t("Notes")}</h3>
                    <ReadableData text={job.notes} language={language} />
                  </>
                )}
              </article>
              <section className="job-panel">
                <h2>{t("Submission history")}</h2>
                {!submissions.length && (
                  <p className="muted">{t("No submissions recorded")}</p>
                )}
                {submissions.map((s) => (
                  <details className="job-submission" key={s.id}>
                    <summary>
                      <span>
                        {s.resumeLabel}
                        <small>
                          {s.submittedOn} · {s.channel}
                        </small>
                      </span>
                      <span className="job-badge">{t("Immutable record")}</span>
                    </summary>
                    {s.hasFile && (
                      <p>
                        <a
                          href={`/api/jobs/${job.id}/submissions/${s.id}/file`}
                        >
                          {t("Download original CV")}: {s.fileName}
                        </a>
                      </p>
                    )}
                    {s.resumeText && (
                      <>
                        <h3>{t("Exact CV text")}</h3>
                        <p className="job-text">{s.resumeText}</p>
                      </>
                    )}
                    {s.coverLetter && (
                      <>
                        <h3>{t("Cover letter / message")}</h3>
                        <p className="job-text">{s.coverLetter}</p>
                      </>
                    )}
                    {s.notes && (
                      <ReadableData text={s.notes} language={language} />
                    )}
                    <h3>{t("Snapshot at submission")}</h3>
                    <p>
                      <strong>{s.snapshot.title}</strong> · {s.snapshot.company}
                    </p>
                    <ReadableData
                      text={s.snapshot.description}
                      language={language}
                    />
                    <Changes changes={s.snapshot.cvChanges} />
                  </details>
                ))}
              </section>
            </>
          )}
        </>
      )}
      {!job && tab === "integration" && (
        <div className="job-integration">
          <section className="job-panel">
            <h2>{t("Conversation instructions")}</h2>
            <p className="job-connection">
              <span aria-hidden="true">◌</span> {t("Connection setup")}
            </p>
            <p>
              {t(
                "An existing ChatGPT conversation cannot write here automatically. Use JSON import now, or configure an authenticated connector to this API.",
              )}
            </p>
            <textarea
              aria-label={t("Conversation instructions")}
              readOnly
              rows={10}
              value={instructions}
            />
            <div className="job-actions">
              <button
                onClick={() =>
                  void action(async () => {
                    try {
                      await navigator.clipboard.writeText(instructions);
                      setNotice("Copied");
                    } catch {
                      throw Error(
                        "Could not copy. Select and copy the text manually.",
                      );
                    }
                  })
                }
              >
                {t("Copy instructions")}
              </button>
              <button className="secondary" onClick={downloadTemplate}>
                {t("Download JSON template")}
              </button>
            </div>
          </section>
          <section className="job-panel">
            <h2>{t("Integration")}</h2>
            <p>
              {t(
                "Create-only access for this account. No access to other users, CV files or database credentials.",
              )}
            </p>
            <code className="job-endpoint">POST /api/job-intake</code>
            <form
              className="job-key-form"
              onSubmit={(e) => {
                e.preventDefault();
                void action(async () => {
                  const r = await api("/jobs/keys", "POST", { name: keyName });
                  setToken(r.token);
                  setRefresh((n) => n + 1);
                });
              }}
            >
              <label>
                {t("Key name")}
                <input
                  required
                  maxLength={80}
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                />
              </label>
              <button disabled={busy}>{t("Create intake key")}</button>
            </form>
            {token && (
              <div className="job-token">
                <p>
                  {t(
                    "Show this key only to your configured integration. It is displayed once.",
                  )}
                </p>
                <textarea
                  readOnly
                  aria-label={t("Integration")}
                  value={token}
                  rows={3}
                />
                <button className="quiet" onClick={() => setToken("")}>
                  {t("Hide key")}
                </button>
              </div>
            )}
            {!keys.length && <p>{t("No keys")}</p>}
            {keys.map((k) => (
              <div className="job-key job-row" key={k.id}>
                <span>
                  {k.name}
                  <small>
                    {t("Expires")}:{" "}
                    {new Date(k.expiresAt).toLocaleDateString(
                      language === "es" ? "es-CR" : "en-US",
                    )}
                  </small>
                </span>
                {k.revoked ? (
                  <small>{t("Revoked")}</small>
                ) : (
                  <button
                    className="quiet"
                    disabled={busy}
                    onClick={() =>
                      void action(async () => {
                        await api("/jobs/keys/" + k.id, "DELETE");
                        setToken("");
                        setRefresh((n) => n + 1);
                      })
                    }
                  >
                    {t("Revoke")}
                  </button>
                )}
              </div>
            ))}
          </section>
        </div>
      )}
    </section>
  );
}
