import { useState } from "react";
import { api } from "./api";
import { fullRoutineDocument } from "./activate-routine.mjs";
import type { Version } from "./Fitness";
type Preview = { document: unknown; expectedHash: string | null; effectiveFrom: string; current: { id: string } | null };
export default function ActivateRoutine({ version, language, onActivated }: { version: Version; language: string; onActivated: (result: Version) => Promise<void> }) {
  const es = language === "es";
  const [preview, setPreview] = useState<Preview | null>(null), [confirmed, setConfirmed] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const message = (e: unknown) => (e as Error).message;
  async function prepare() {
    setBusy(true); setError(""); setConfirmed(false);
    try {
      const next = fullRoutineDocument(version.document, "full-" + new Date().toISOString().replace(/[^0-9]/g, ""));
      const result = await api("/fitness/import/preview", "POST", next) as Preview;
      if (result.current?.id !== version.id) throw new Error(es ? "El plan cambió. Vuelve a abrir su última versión." : "The plan changed. Reopen its latest version.");
      setPreview(result);
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  }
  return <section className="routine-activation" aria-label={es ? "Activar rutina completa" : "Activate full routine"}>
    <h3>{es ? "Activar rutina completa" : "Activate full routine"}</h3>
    <p>{es ? "Habilita las rutinas propuestas de este plan sin subir otro archivo. Se guardará una nueva versión y el historial anterior se conservará." : "Enable this plan’s proposed routines without uploading another file. A new version will preserve your previous history."}</p>
    {error && <p className="error" role="alert">{error}</p>}
    {!preview ? <button type="button" disabled={busy} onClick={prepare}>{busy ? (es ? "Preparando…" : "Preparing…") : (es ? "Activar rutina completa" : "Activate full routine")}</button> : <div>
      <p><strong>{es ? "Vigente desde" : "Effective from"}: {new Intl.DateTimeFormat(es ? "es-CR" : "en-US", {dateStyle:"long", timeZone:"UTC"}).format(new Date(preview.effectiveFrom + "T12:00:00Z"))}</strong></p>
      <p>{es ? "La agenda usará las rutinas principales desde esa fecha. Las sesiones ya iniciadas y el archivo original conservarán sus datos. Esta acción no ajusta ejercicios ni cargas." : "The schedule will use the main routines from that date. Existing sessions and the original source keep their data. This action does not adjust exercises or loads."}</p>
      <label className="routine-activation-check"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} /><span>{es ? "Confirmo que ya cuento con la valoración específica indicada y que los ejercicios y cargas propuestos coinciden con lo autorizado." : "I confirm I have the specific clearance indicated and the proposed exercises and loads match what was authorized."}</span></label>
      <div className="fitness-actions">
        <button type="button" disabled={busy || !confirmed} onClick={async () => {
          if (!confirmed || busy) return;
          setBusy(true); setError("");
          try {
            const result = await api("/fitness/import/confirm", "POST", {document:preview.document, expectedHash:preview.expectedHash, confirm:true});
            setPreview(null); setConfirmed(false); await onActivated(result);
          } catch (e) { setError(message(e)); } finally { setBusy(false); }
        }}>{busy ? (es ? "Guardando…" : "Saving…") : (es ? "Confirmar activación" : "Confirm activation")}</button>
        <button type="button" className="quiet" disabled={busy} onClick={() => {setPreview(null);setConfirmed(false);setError("");}}>{es ? "Cancelar" : "Cancel"}</button>
      </div>
    </div>}
  </section>;
}
