// Storage and API values remain exact integer seconds. Only the UI uses hours/minutes.
const number = (value, language) => new Intl.NumberFormat(language === "es" ? "es" : "en", { maximumFractionDigits: 2 }).format(value);
export function formatDuration(seconds, language = "es") {
  if (seconds == null) return "—";
  const hours = Math.floor(seconds / 3600), minutes = (seconds % 3600) / 60;
  if (!hours) return `${number(minutes, language)} min`;
  return `${hours} h${minutes ? ` ${number(minutes, language)} min` : ""}`;
}
export function formatDurationRange(range, language = "es") {
  if (!range) return "—";
  const { min, max } = range;
  if (min === max) return formatDuration(min, language);
  if (min != null && max != null && max < 3600) return `${number(min / 60, language)}–${number(max / 60, language)} min`;
  if (min != null && max != null && min % 3600 === 0 && max % 3600 === 0) return `${min / 3600}–${max / 3600} h`;
  return `${formatDuration(min, language)}–${formatDuration(max, language)}`;
}
export function durationParts(seconds) {
  return seconds == null ? {hours: "", minutes: ""} : { hours: Math.floor(seconds / 3600), minutes: Number(((seconds % 3600) / 60).toFixed(6)) };
}
export function changeDurationPart(seconds, part, input) {
  const parts = durationParts(seconds), other = part === "hours" ? "minutes" : "hours";
  if (input === "" && !Number(parts[other])) return null;
  parts[part] = input === "" ? 0 : Number(input);
  return Math.round(Number(parts.hours) * 3600 + Number(parts.minutes) * 60);
}
