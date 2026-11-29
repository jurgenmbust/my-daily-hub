import { changeDurationPart, durationParts } from "./duration.mjs";
export default function DurationInput({ value, onChange, language }: { value: number | null; onChange: (value: number | null) => void; language: string }) {
  const es = language === "es", parts = durationParts(value);
  return <div className="fitness-duration">
    <span>{es ? "Duración" : "Duration"}</span>
    <div className="fitness-duration-parts">
      <label>{es ? "Horas" : "Hours"}<input type="number" min="0" max="24" step="1" value={parts.hours} onChange={e => onChange(changeDurationPart(value, "hours", e.target.value))} /></label>
      <label>{es ? "Minutos" : "Minutes"}<input type="number" min="0" max={Number(parts.hours) >= 24 ? 0 : 59.99} step="any" value={parts.minutes} onChange={e => onChange(changeDurationPart(value, "minutes", e.target.value))} /></label>
    </div>
  </div>;
}
