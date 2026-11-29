import type { FitnessEvent } from "./Fitness";
import { shift } from "./schedule.mjs";
import { translate } from "./i18n.mjs";
export default function FitnessHome({
  events,
  today,
  language,
  loading,
  onOpen,
  onBrowse,
}: {
  events: FitnessEvent[];
  today: string;
  language: "es" | "en";
  loading: boolean;
  onOpen: (event: FitnessEvent) => void;
  onBrowse: () => void;
}) {
  const es = language === "es",
    monday = shift(
      today,
      -((new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7),
    );
  const week = events.filter(
      (e) =>
        e.date >= monday && e.date <= shift(monday, 6) && e.status !== "rest",
    ),
    done = week.filter((e) => e.status === "completed").length;
  const daily = events.filter((e) => e.date === today);
  return (
    <section
      className="home-fitness"
      aria-label={es ? "Fitness de hoy" : "Today’s fitness"}
    >
      <div className="section-title">
        <div>
          <p className="eyebrow">FITNESS</p>
          <h2>{es ? "Tu movimiento de hoy" : "Your movement today"}</h2>
        </div>
        <button type="button" className="quiet" onClick={onBrowse}>
          {es ? "Ver Fitness" : "Open Fitness"} →
        </button>
      </div>
      {loading ? (
        <p role="status">
          {es ? "Cargando tus entrenamientos…" : "Loading your workouts…"}
        </p>
      ) : (
        <>
          {week.length > 0 && (
            <div className="home-fitness-progress">
              <span>
                {es
                  ? `${done} de ${week.length} entrenamientos completados esta semana`
                  : `${done} of ${week.length} workouts completed this week`}
              </span>
              <progress
                value={done}
                max={week.length}
                aria-label={
                  es ? "Entrenamientos de la semana" : "Weekly workouts"
                }
              />
            </div>
          )}
          {daily.length ? (
            <div className="home-fitness-list">
              {daily.map((e) => (
                <article key={e.planId}>
                  <div>
                    <small>{e.planName}</small>
                    <h3>{e.title || e.planName}</h3>
                    <span className={"fitness-home-status status-" + e.status}>
                      {translate(language, e.status)}
                    </span>
                  </div>
                  <button type="button" onClick={() => onOpen(e)}>
                    {e.sessionId
                      ? e.status === "in_progress"
                        ? es
                          ? "Continuar"
                          : "Continue"
                        : es
                          ? "Ver sesión"
                          : "View session"
                      : e.canStart
                        ? es
                          ? "Comenzar"
                          : "Start"
                        : es
                          ? "Ver plan"
                          : "View plan"}
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <p className="muted">
              {es
                ? "No tienes entrenamientos programados para hoy. Puedes consultar o importar tus planes en Fitness."
                : "No workouts scheduled today. Browse or import your plans in Fitness."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
