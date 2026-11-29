import { useState } from "react";
const art: Record<string, { file: string; aliases: string[] }> = {
  walking: {
    file: "walking",
    aliases: [
      "caminata suave",
      "caminata continua",
      "caminadora",
      "caminata",
      "walking",
    ],
  },
  "bench-press": {
    file: "dumbbell-bench-press",
    aliases: ["press de pecho con mancuernas", "dumbbell bench press"],
  },
  "seated-curl": {
    file: "seated-dumbbell-curl",
    aliases: ["curl de biceps sentado", "seated dumbbell curl"],
  },
  "calf-raise": {
    file: "calf-raise",
    aliases: ["elevacion de talones", "standing calf raise"],
  },
};
export default function ExerciseGuide({
  exercise,
  language,
}: {
  exercise: { name: string; image_key?: string | null };
  language: string;
}) {
  const [failed, setFailed] = useState(false);
  const name = exercise.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  const guide =
    (exercise.image_key && art[exercise.image_key]) ||
    Object.values(art).find((g) => g.aliases.includes(name));
  if (!guide || failed) return null;
  return (
    <figure className="exercise-guide">
      <img
        loading="lazy"
        decoding="async"
        src={`/exercise-guides/${guide.file}.png`}
        alt={
          language === "es"
            ? `Ilustración orientativa: ${exercise.name}`
            : `Reference illustration: ${exercise.name}`
        }
        onError={() => setFailed(true)}
      />
      <figcaption>
        {language === "es"
          ? "Ilustración orientativa. Sigue la variante, el apoyo y la carga de tu plan; la imagen no autoriza el ejercicio."
          : "Reference only. Follow your plan's variant, support and load; the image does not clear an exercise."}
        <small>
          <a
            href="https://alexmollard.github.io/Open-Exercise-Art/"
            target="_blank"
            rel="noreferrer"
          >
            Alex Mollard · Open Exercise Art
          </a>{" "}
          ·{" "}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY-SA 4.0
          </a>{" "}
          ·{" "}
          {language === "es"
            ? "Origen IA; sin modificar"
            : "AI-origin artwork; unmodified"}
        </small>
      </figcaption>
    </figure>
  );
}
