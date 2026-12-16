import { useEffect, useState } from "react";
const routes: Record<string, string> = {
  Today: "today",
  "All tasks": "tasks",
  Calendar: "calendar",
  Fitness: "fitness",
  "Job applications": "jobs",
  Roadmap: "roadmap",
  Settings: "settings",
};
function currentPage() {
  return (
    Object.keys(routes).find(
      (page) => routes[page] === location.hash.slice(2),
    ) || "Today"
  );
}
export default function usePage(): [string, (page: string) => void] {
  const [page, update] = useState(currentPage);
  useEffect(() => {
    if (!location.hash) history.replaceState(null, "", "#/today");
    const sync = () => update(currentPage());
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);
  return [
    page,
    (next) => {
      const hash = "#/" + (routes[next] || "today");
      if (location.hash !== hash) history.pushState(null, "", hash);
      update(next);
    },
  ];
}
